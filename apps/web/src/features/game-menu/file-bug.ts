import type { BugCapture } from './BugComposer';
import { uploadPrivateChatAttachment } from '../build-chat/attachments';
import { api } from '../../lib/api/client';
import type { ReportResult } from '../bug-report/send';

type Start = (input: {
  gameId: string;
  branchId: string;
  kind: 'repair';
  reportId: string;
  text: string;
  idempotencyKey: string;
}) => Promise<{ conversationId: string }>;
type Report = (input: { text: string; skipRepair?: boolean; requestKey?: string }) => Promise<ReportResult>;

/** The report route caps a report's text; the description comes first so the log is what gets cut. */
export const REPORT_TEXT_MAX = 2000;

/**
 * Stores the report before starting an editor's private repair conversation. Player reports stay in intake.
 */
export async function fileBug(
  deps: { start: Start; report: Report },
  target: { gameId: string; branchId: string; owner: boolean },
  bug: { text: string; log: string; attempt: string; captures?: BugCapture[] },
): Promise<{ jobId?: string; conversationDraft?: { gameId: string; branchId: string; title: string } }> {
  const report = await deps.report({
    text: `${bug.text}\n\n${bug.log}`.slice(0, REPORT_TEXT_MAX),
    skipRepair: true,
    requestKey: `bug-${bug.attempt}`,
  });
  if (!target.owner) return {};
  if (!('reportId' in report)) throw new Error('bug_report_queued');
  const result = await deps.start({
    gameId: target.gameId,
    branchId: target.branchId,
    kind: 'repair',
    reportId: report.reportId,
    text: bug.text,
    idempotencyKey: `edit:bug-${bug.attempt}`,
  });
  const fullLog = `${bug.text}\n\n${bug.log}`.length > REPORT_TEXT_MAX ? bug.log : undefined;
  if (bug.captures?.length || fullLog)
    await attachCaptures(target.gameId, result.conversationId, bug.attempt, bug.captures ?? [], fullLog);
  return {
    jobId: result.conversationId,
    conversationDraft: { gameId: target.gameId, branchId: target.branchId, title: 'Bug report' },
  };
}

async function attachCaptures(
  gameId: string,
  conversationId: string,
  attempt: string,
  captures: BugCapture[],
  fullLog?: string,
): Promise<void> {
  const requestDeadline = AbortSignal.timeout(10_000);
  const messageId = `m_${attempt}`;
  const path = `/games/${encodeURIComponent(gameId)}/conversations/${encodeURIComponent(conversationId)}/messages`;
  const history = await api<{ messages: Array<{ id: string }> }>(`${path}?since=0&sync=false`, {
    signal: requestDeadline,
  });
  if (history.messages.some((message) => message.id === messageId)) return;
  const uploadDeadline = AbortSignal.any([requestDeadline, AbortSignal.timeout(7_000)]);
  const logAttachment = fullLog
    ? await uploadPrivateChatAttachment(
        gameId,
        conversationId,
        new File([fullLog], 'game-diagnostics.txt', { type: 'text/plain' }),
        'text/plain',
        uploadDeadline,
      )
    : undefined;
  const results = await Promise.allSettled(
    captures.slice(0, 3).map(async ({ label, image }) => {
      const encoded = image.slice(image.indexOf(',') + 1);
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      const slug = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/gu, '-')
        .replace(/^-|-$/gu, '');
      const name = `game-${slug}.webp`;
      const file = new File([bytes], name, { type: 'image/webp' });
      return uploadPrivateChatAttachment(gameId, conversationId, file, 'image/webp', uploadDeadline);
    }),
  );
  const attachments = [
    ...(logAttachment ? [logAttachment] : []),
    ...results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
  ];
  if (attachments.length === 0) throw new Error('bug_capture_upload_failed');
  await api(path, {
    method: 'POST',
    json: {
      id: messageId,
      text: fullLog ? 'Game diagnostics and screenshots' : 'Recent game screenshots',
      attachments: attachments.map(({ id }) => id),
    },
    signal: requestDeadline,
  });
}
