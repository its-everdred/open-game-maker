import { useEffect, useRef, useState } from 'react';
import { BRIDGE_MAX_BYTES, type ArenaPlacement, type GameManifest } from '@ogm/contracts/browser';
import { GlassButton } from '../../components/glass';
import { normalizeFramePoint } from './canvas';
import type { GameFrameController } from './frame';

type Enemy = NonNullable<NonNullable<GameManifest['editorPanels']>[number]['arena']>['enemies'][number];

export type ArenaControls = {
  selected?: string;
  layout: ArenaPlacement[];
  playing: boolean;
  pending: number;
  error?: string;
  select(enemy: Enemy): void;
  remove(id: string): void;
  play(): void;
  reset(): void;
  close(cancelPending?: boolean): void;
  place(point: { x: number; y: number }): void;
};

/** Arena layouts live for the editor session; game data is copied, never interpreted by the host. */
export function useArena(
  frame: GameFrameController | undefined,
  session: string,
  setPlaying: (playing: boolean) => void,
): ArenaControls {
  const [layout, setLayout] = useState<ArenaPlacement[]>([]);
  const [selected, setSelected] = useState<Enemy>();
  const [playing, setArenaPlaying] = useState(false);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string>();
  const current = useRef({ layout, selected, playing, frame, pending: 0, closing: false, generation: 0 });
  current.current.layout = layout;
  current.current.selected = selected;
  current.current.playing = playing;
  current.current.frame = frame;
  useEffect(() => {
    current.current.generation += 1;
    current.current.layout = [];
    current.current.selected = undefined;
    current.current.playing = false;
    current.current.pending = 0;
    current.current.closing = false;
    setPending(0);
    setError(undefined);
    setLayout([]);
    setSelected(undefined);
    setArenaPlaying(false);
    return () => {
      current.current.generation += 1;
    };
  }, [session, frame]);
  const send = (phase: 'edit' | 'play' | 'reset' | 'close', next: ArenaPlacement[]) =>
    current.current.frame?.editorArena?.({ phase, layout: structuredClone(next) });
  const commit = (next: ArenaPlacement[]) => {
    // The bridge serializes the whole envelope; reserve its maximum message ID length.
    const envelope = { v: 1, id: 'x'.repeat(64), t: 'editor.arena', payload: { phase: 'reset', layout: next } };
    if (JSON.stringify(envelope).length > BRIDGE_MAX_BYTES) {
      setError('The arena is full. Remove an enemy before placing another.');
      return;
    }
    try {
      send('edit', next);
      current.current.layout = next;
      setLayout(next);
      setError(undefined);
    } catch {
      setError('Could not update the arena. Try again.');
    }
  };
  return {
    selected: selected?.id,
    layout,
    playing,
    pending,
    error,
    select(enemy) {
      if (!current.current.frame || current.current.playing) return;
      current.current.closing = false;
      current.current.frame.setMode('edit');
      setPlaying(false);
      current.current.selected = enemy;
      setSelected(enemy);
      send('edit', current.current.layout);
    },
    remove(id) {
      if (current.current.playing) return;
      commit(current.current.layout.filter((entry) => entry.id !== id));
    },
    play() {
      if (!current.current.frame || current.current.playing || current.current.pending > 0) return;
      current.current.generation += 1;
      send('play', current.current.layout);
      current.current.playing = true;
      setArenaPlaying(true);
      setPlaying(true);
      current.current.frame.setMode('play');
      current.current.frame.focusGame?.();
    },
    reset() {
      if (!current.current.frame || current.current.pending > 0) return;
      current.current.generation += 1;
      current.current.frame.setMode('edit');
      send('reset', current.current.layout);
      current.current.playing = false;
      setArenaPlaying(false);
      setPlaying(false);
    },
    close(cancelPending = false) {
      if (!current.current.selected && !current.current.closing) return;
      if (current.current.pending > 0 && !cancelPending) {
        current.current.closing = true;
        current.current.selected = undefined;
        setSelected(undefined);
        return;
      }
      current.current.generation += 1;
      current.current.pending = 0;
      current.current.closing = false;
      setPending(0);
      if (current.current.playing) {
        current.current.frame?.setMode('edit');
        send('reset', current.current.layout);
        setPlaying(false);
      }
      send('close', current.current.layout);
      current.current.playing = false;
      current.current.selected = undefined;
      setArenaPlaying(false);
      setSelected(undefined);
    },
    place(point) {
      const state = current.current;
      const enemy = state.selected;
      const activeFrame = state.frame;
      const generation = state.generation;
      if (!enemy || !activeFrame || state.playing || state.layout.length >= 500) return;
      current.current.pending += 1;
      setPending(current.current.pending);
      void activeFrame
        .project(point.x, point.y, enemy.id)
        .then((position) => {
          if (
            !position ||
            current.current.generation !== generation ||
            current.current.frame !== activeFrame ||
            current.current.layout.length >= 500 ||
            current.current.playing
          )
            return;
          commit([
            ...current.current.layout,
            {
              id: crypto.randomUUID(),
              enemy: enemy.id,
              position,
              ...(enemy.data === undefined ? {} : { data: structuredClone(enemy.data) }),
            },
          ]);
        })
        .catch(() => {
          if (current.current.generation === generation) setError('Could not place the enemy. Try again.');
        })
        .finally(() => {
          if (current.current.generation !== generation) return;
          current.current.pending -= 1;
          setPending(current.current.pending);
          if (current.current.pending === 0 && current.current.closing) {
            current.current.closing = false;
            send('close', current.current.layout);
          }
        });
    },
  };
}

export function ArenaPanel({
  enemies,
  arena,
  disabled,
}: {
  enemies: readonly Enemy[];
  arena: ArenaControls;
  disabled: boolean;
}) {
  return (
    <>
      {arena.error ? <p role="alert">{arena.error}</p> : null}
      <section className="dev-control-group" aria-label="Enemies">
        <h3>Enemies</h3>
        {enemies.map((enemy) => (
          <GlassButton
            key={enemy.id}
            size="sm"
            disabled={disabled || arena.playing}
            aria-pressed={arena.selected === enemy.id}
            onClick={() => arena.select(enemy)}
          >
            {enemy.label}
          </GlassButton>
        ))}
      </section>
      {arena.layout.map((entry) => (
        <GlassButton
          key={entry.id}
          size="sm"
          disabled={disabled || arena.playing}
          onClick={() => arena.remove(entry.id)}
        >
          Remove {enemies.find((enemy) => enemy.id === entry.enemy)?.label ?? entry.enemy} (
          {entry.position.map((n) => Number(n.toFixed(2))).join(', ')})
        </GlassButton>
      ))}
      <section className="dev-control-group" aria-label="Arena playtest">
        <GlassButton
          size="sm"
          disabled={disabled || arena.playing || !arena.selected || arena.pending > 0}
          onClick={arena.play}
        >
          Play
        </GlassButton>
        <GlassButton size="sm" disabled={disabled || !arena.selected || arena.pending > 0} onClick={arena.reset}>
          Reset
        </GlassButton>
      </section>
    </>
  );
}

export function ArenaSurface({ arena }: { arena: ArenaControls }) {
  return (
    <div className="editor-canvas-overlay">
      <div
        className="editor-canvas-surface"
        aria-label="Arena placement"
        onPointerUp={(event) => {
          if (event.button !== 0) return;
          arena.place(normalizeFramePoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect()));
        }}
      />
    </div>
  );
}
