import { speak, type SpeakHandle } from '@ogm/voice-client';
import { loadSettings } from '../editor/hud/settings';
import type { StreamedChatMessage } from '../build-chat/stream';

type ReplyMessage = Pick<StreamedChatMessage, 'id' | 'actor' | 'kind' | 'text' | 'at'>;
import { isLiveVoiceActive, liveVoiceEvent } from './live';
import { changedEvent, loadVoicePreferences } from './settings';

const spokenIds = new Set<string>();

/** Read only new agent text, never replay the history delivered when a stream opens. */
export function createReplyReader(startedAt = Date.now()) {
  const seen = new Set<string>();
  const queue: string[] = [];
  let current: SpeakHandle | undefined;
  let stopped = false;
  const allowed = () => {
    try {
      return loadVoicePreferences().readReplies && !loadSettings().mute && !document.hidden && !isLiveVoiceActive();
    } catch {
      return false;
    }
  };
  const next = () => {
    if (stopped || current || !queue.length || !allowed()) return;
    try {
      current = speak(queue.shift()!, {
        onEnd: () => {
          current = undefined;
          next();
        },
      });
    } catch {
      queue.length = 0;
      current = undefined;
    }
  };
  const changed = () => {
    if (!allowed()) {
      queue.length = 0;
      current?.cancel();
      current = undefined;
    }
  };
  window.addEventListener(changedEvent, changed);
  window.addEventListener(liveVoiceEvent, changed);
  window.addEventListener('ogm:player-settings', changed);
  window.addEventListener('storage', changed);
  document.addEventListener('visibilitychange', changed);
  return {
    push(message: ReplyMessage) {
      if (seen.has(message.id)) return;
      seen.add(message.id);
      const at = Date.parse(message.at);
      if (
        !Number.isFinite(at) ||
        message.actor !== 'agent' ||
        message.kind !== 'text' ||
        !message.text?.trim() ||
        at < startedAt ||
        !allowed() ||
        spokenIds.has(message.id)
      )
        return;
      spokenIds.add(message.id);
      if (spokenIds.size > 2048) spokenIds.delete(spokenIds.values().next().value!);
      queue.push(message.text);
      next();
    },
    dispose() {
      stopped = true;
      queue.length = 0;
      current?.cancel();
      window.removeEventListener(changedEvent, changed);
      window.removeEventListener(liveVoiceEvent, changed);
      window.removeEventListener('ogm:player-settings', changed);
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', changed);
    },
  };
}
