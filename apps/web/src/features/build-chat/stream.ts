import type { BuildChatMessage } from '@ogm/contracts';
import { api } from '../../lib/api/client';

export type StreamedChatMessage = Omit<BuildChatMessage, 'id' | 'kind'> & {
  id: string;
  kind: string;
  optimistic?: boolean;
  awaitingAdmission?: boolean;
  sequence?: number;
};

type EventSourceFactory = (url: string) => EventSource;

export function reduceMessages(messages: StreamedChatMessage[], incoming: StreamedChatMessage): StreamedChatMessage[] {
  const withoutDuplicate = messages.filter((message) => message.id !== incoming.id);
  if (
    incoming.optimistic &&
    incoming.awaitingAdmission &&
    withoutDuplicate.some((row) => matchesOptimistic(incoming, row))
  )
    return withoutDuplicate;
  const reconciled = incoming.optimistic
    ? withoutDuplicate
    : withoutDuplicate.filter((message) => !matchesOptimistic(message, incoming));
  return [...reconciled, incoming].sort((left, right) => {
    if (left.sequence !== undefined && right.sequence !== undefined) return left.sequence - right.sequence;
    if (left.optimistic !== right.optimistic) return left.optimistic ? 1 : -1;
    return left.id.localeCompare(right.id);
  });
}

export function chatStreamUrl(jobId: string, since: number): string {
  return `/api/v1/jobs/${encodeURIComponent(jobId)}/chat?since=${since}`;
}

export function subscribeChat(
  jobId: string,
  initialSince: number,
  onMessage: (message: StreamedChatMessage, sequence: number) => void,
  makeEventSource: EventSourceFactory = (url) => new EventSource(url),
): () => void {
  let since = initialSince;
  let source: EventSource | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let retryAttempt = 0;
  let stopped = false;

  const open = () => {
    if (stopped) return;
    const current = makeEventSource(chatStreamUrl(jobId, since));
    source = current;
    current.onopen = () => {
      retryAttempt = 0;
    };
    current.addEventListener('message', (event) => {
      if (stopped) return;
      const message = event as MessageEvent<string>;
      try {
        const parsed = JSON.parse(message.data) as StreamedChatMessage;
        const sequence = Number(message.lastEventId);
        if (Number.isSafeInteger(sequence) && sequence >= 0) since = Math.max(since, sequence);
        onMessage(parsed, since);
      } catch {
        // A malformed row is isolated to this event; the next valid row can still advance the chat.
      }
    });
    current.onerror = () => {
      if (stopped || source !== current) return;
      current.close();
      source = undefined;
      const delay = Math.min(1_000 * 2 ** retryAttempt, 30_000);
      retryAttempt += 1;
      retry = setTimeout(open, delay);
    };
  };

  open();
  return () => {
    stopped = true;
    clearTimeout(retry);
    source?.close();
  };
}

export function subscribePrivateChat(
  gameId: string,
  conversationId: string,
  onMessage: (message: StreamedChatMessage, sequence: number) => void,
): () => void {
  let stopped = false;
  let cursor = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const poll = async () => {
    try {
      const page = await api<{
        messages: Array<{
          seq: number;
          id: string;
          at: string;
          actor: StreamedChatMessage['actor'];
          kind: string;
          text: string | null;
          attachments?: StreamedChatMessage['attachments'];
        }>;
        nextSince: number;
      }>(
        `/games/${encodeURIComponent(gameId)}/conversations/${encodeURIComponent(conversationId)}/messages?since=${cursor}`,
      );
      if (stopped) return;
      for (const { seq, text, ...message } of page.messages)
        onMessage({ ...message, job_id: conversationId, sequence: seq, ...(text === null ? {} : { text }) }, seq);
      cursor = page.nextSince;
    } catch {
      // The next poll retries while the conversation remains open.
    } finally {
      if (!stopped) timer = setTimeout(() => void poll(), 3000);
    }
  };
  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

function matchesOptimistic(left: StreamedChatMessage, right: StreamedChatMessage): boolean {
  if (!left.optimistic || right.actor !== 'creator' || left.actor !== right.actor) return false;
  if (left.awaitingAdmission)
    return left.job_id === right.job_id && (left.text === right.text || left.text?.slice(0, 4000) === right.text);
  if (left.text !== right.text) return false;
  const delta = Date.parse(right.at) - Date.parse(left.at);
  return Math.abs(delta) <= 5_000;
}
