import type { OpenExecutorVoice } from '../build-chat/voice';
import { cancelSpeech, enqueueSpeech } from '../voice-preferences/speech-queue';
import { useThreadStore } from './thread';

const TURN_MARKER = /\n+\[Sent from Open Game Maker: two-way voice, turn ([a-f0-9]{16})(?:, [^\]\n]+)?\]\s*$/u;

/** Read from the same journal shown in the thread, starting after this call's first delivered turn. */
export function startExecutorVoiceSession(
  creatorId: string,
  point: ReturnType<OpenExecutorVoice>['point'],
  onPointDelivered: () => void,
  onClose: () => void,
  onReply: Parameters<OpenExecutorVoice>[0],
  onSpoken: Parameters<OpenExecutorVoice>[1],
): Omit<ReturnType<OpenExecutorVoice>, 'hasPendingPoint'> {
  const owner = Symbol('Executor voice');
  const initial = useThreadStore.getState();
  const baseline = initial.owner === creatorId ? initial.after : 0;
  let anchor: { requestId?: number; marker?: string } | undefined;
  let cursor: number | undefined;
  let closed = false;

  const read = (state: ReturnType<typeof useThreadStore.getState>) => {
    if (closed || state.owner !== creatorId) return;
    if (cursor === undefined && anchor) {
      const { requestId, marker } = anchor;
      cursor =
        state.journal.find(
          (message) =>
            message.role === 'operator' &&
            (message.pos ?? 0) > baseline &&
            ((requestId !== undefined && message.request_id === requestId) ||
              (marker !== undefined && message.request_id == null && TURN_MARKER.exec(message.text)?.[1] === marker)),
        )?.pos ?? undefined;
    }
    if (cursor === undefined) return;
    for (const message of state.journal) {
      if (message.pos == null || message.pos <= cursor) continue;
      cursor = message.pos;
      const text = message.text.trim();
      if (message.role !== 'executor' || !text) continue;
      onReply(message.id, text);
      if (!document.hidden) enqueueSpeech(owner, text, onSpoken);
    }
  };
  const unsubscribe = useThreadStore.subscribe(read);
  return {
    point,
    delivered(frame) {
      if (closed || (frame.status !== 'delivered' && frame.status !== 'queued')) return;
      if (frame.pointed === true) onPointDelivered();
      if (anchor || cursor !== undefined) return;
      const requestId = typeof frame.request_id === 'number' ? frame.request_id : undefined;
      const marker = typeof frame.turn_marker === 'string' ? frame.turn_marker : undefined;
      if (requestId !== undefined || marker !== undefined) anchor = { requestId, marker };
      if (typeof frame.message_pos === 'number' && frame.message_pos > baseline) cursor = frame.message_pos;
      read(useThreadStore.getState());
    },
    close() {
      if (closed) return;
      closed = true;
      unsubscribe();
      cancelSpeech(owner);
      onClose();
    },
  };
}
