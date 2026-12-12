import { speak, type SpeakHandle } from '@ogm/voice-client';

type Entry = { owner: symbol; text: string; onEnd?: () => void };
type Playback = { entry: Entry; handle?: SpeakHandle };
const queue: Entry[] = [];
let current: Playback | undefined;

function next() {
  if (current || !queue.length) return;
  const entry = queue.shift()!;
  const playback: Playback = { entry };
  current = playback;
  try {
    playback.handle = speak(entry.text, {
      onEnd: () => {
        if (current !== playback) return;
        current = undefined;
        if (!queue.some((queued) => queued.owner === entry.owner)) entry.onEnd?.();
        next();
      },
    });
  } catch {
    if (current === playback) current = undefined;
    next();
  }
}

export function enqueueSpeech(owner: symbol, text: string, onEnd?: () => void) {
  queue.push({ owner, text, onEnd });
  next();
}

export function cancelSpeech(owner: symbol) {
  for (let index = queue.length - 1; index >= 0; index--) {
    if (queue[index]?.owner === owner) queue.splice(index, 1);
  }
  if (current?.entry.owner !== owner) return;
  const playback = current;
  current = undefined;
  playback.handle?.cancel();
  queueMicrotask(next);
}
