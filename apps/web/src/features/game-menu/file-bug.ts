import type { BugCapture } from './BugComposer';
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

/** Store private evidence before releasing an editor's repair conversation. Player reports stay in intake. */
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
  if (bug.captures?.length || `${bug.text}\n\n${bug.log}`.length > REPORT_TEXT_MAX) {
    const saved = await api<{ bundleKey?: string }>(`/reports/${encodeURIComponent(report.reportId)}/bundle`, {
      method: 'POST',
      json: { version: 1, log: bug.log, captures: (bug.captures ?? []).slice(0, 3) },
      signal: AbortSignal.timeout(10_000),
    });
    if (!saved.bundleKey) throw new Error('bug_capture_upload_failed');
  }
  const result = await deps.start({
    gameId: target.gameId,
    branchId: target.branchId,
    kind: 'repair',
    reportId: report.reportId,
    text: bug.text,
    idempotencyKey: `edit:bug-${bug.attempt}`,
  });
  return {
    jobId: result.conversationId,
    conversationDraft: { gameId: target.gameId, branchId: target.branchId, title: 'Bug report' },
  };
}
