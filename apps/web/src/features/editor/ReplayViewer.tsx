import { useEffect, useMemo, useState } from 'react';

import { parseReplay, type ReplayRecord } from '@gm/host';

import type { GameFrameController } from './frame';
import './replay-viewer.css';

/** A compact editor panel that scrubs the running game using the replay's original assets. */
export function ReplayViewer({ frame, onClose }: { frame: GameFrameController; onClose(): void }) {
  const [replay, setReplay] = useState<ReplayRecord>();
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [seeking, setSeeking] = useState(false);
  const lastTick = replay?.keyframes.at(-1)?.tick ?? replay?.inputs.at(-1)?.tick ?? 0;
  const markers = useMemo(() => replay?.events ?? [], [replay]);

  useEffect(() => {
    frame.pause();
    return () => frame.resume();
  }, [frame]);

  const load = async (file?: File) => {
    if (!file) return;
    try {
      const next = parseReplay(JSON.parse(await file.text()));
      if (!next.meta.replayable) throw new Error('This replay cannot be played deterministically.');
      if (!frame.seekReplay) throw new Error('This game build does not support replay playback.');
      setReplay(next);
      setTick(next.keyframes[0]?.tick ?? 0);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read replay.');
    }
  };

  const seek = async (target: number) => {
    setTick(target);
    if (!replay || !frame.seekReplay) return;
    setSeeking(true);
    setError('');
    try {
      await frame.seekReplay(replay, target);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not seek replay.');
    } finally {
      setSeeking(false);
    }
  };

  return (
    <section className="replay-viewer" aria-label="Replay viewer">
      <header className="replay-viewer-header">
        <h2>Replay</h2>
        <button type="button" aria-label="Close replay viewer" onClick={onClose}>
          ×
        </button>
      </header>
      <label className="replay-viewer-file">
        Open replay
        <input
          type="file"
          accept="application/json,.json"
          onChange={(event) => void load(event.currentTarget.files?.[0])}
        />
      </label>
      {replay ? (
        <>
          <input
            aria-label="Replay position"
            type="range"
            min={replay.keyframes[0]?.tick ?? 0}
            max={lastTick}
            step={1}
            value={Math.min(tick, lastTick)}
            disabled={seeking || lastTick === (replay.keyframes[0]?.tick ?? 0)}
            onChange={(event) => void seek(Number(event.currentTarget.value))}
          />
          <output>{tick}</output>
          <nav className="replay-viewer-events" aria-label="Replay events">
            {markers.map((event, index) => (
              <button key={`${event.tick}-${event.kind}-${index}`} type="button" onClick={() => void seek(event.tick)}>
                {event.kind} · {event.tick}
              </button>
            ))}
          </nav>
        </>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
