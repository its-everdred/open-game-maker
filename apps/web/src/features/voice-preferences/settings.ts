export type VoicePreferences = { talkLive: boolean; readReplies: boolean };
const key = 'ogm.voice-preferences';
export const changedEvent = 'ogm:voice-preferences';
let fallback: VoicePreferences = { talkLive: true, readReplies: false };
let memoryOnly = false;

export function loadVoicePreferences(storage?: Storage): VoicePreferences {
  if (memoryOnly && !storage) return fallback;
  try {
    const value: unknown = JSON.parse((storage ?? window.localStorage).getItem(key) ?? '{}');
    if (typeof value === 'object' && value !== null) {
      const record = value as Record<string, unknown>;
      return { talkLive: record.talkLive !== false, readReplies: record.readReplies === true };
    }
  } catch {
    return fallback;
  }
  return { talkLive: true, readReplies: false };
}

export function saveVoicePreferences(value: VoicePreferences, storage?: Storage): VoicePreferences {
  fallback = value;
  try {
    (storage ?? window.localStorage).setItem(key, JSON.stringify(value));
    if (!storage) memoryOnly = false;
  } catch {
    if (!storage) memoryOnly = true;
    // Keep the current in-memory choice.
  }
  window.dispatchEvent(new CustomEvent(changedEvent, { detail: value }));
  return value;
}
