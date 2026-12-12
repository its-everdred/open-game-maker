import { useEffect, useRef, useState } from 'react';
import { BRIDGE_MAX_BYTES, type ArenaPlacement, type GameManifest } from '@ogm/contracts/browser';
import { GlassButton } from '../../components/glass';
import { setPlayMode } from '../../lib/input/gamepad';
import { pushToast } from '../../lib/notify/slice';
import { normalizeFramePoint } from './canvas';
import type { GameFrameController } from './frame';

type Enemy = NonNullable<NonNullable<GameManifest['editorPanels']>[number]['arena']>['enemies'][number];

export type ArenaControls = {
  active: boolean;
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
  menuOpen = false,
): ArenaControls {
  const [active, setActive] = useState(false);
  const [layout, setLayout] = useState<ArenaPlacement[]>([]);
  const [selected, setSelected] = useState<Enemy>();
  const [playing, setArenaPlaying] = useState(false);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string>();
  const current = useRef({ active, layout, selected, playing, frame, pending: 0, closing: false, generation: 0 });
  const operation = useRef<
    { id: string; phase: 'edit' | 'play' | 'reset' | 'close'; resetBeforeClose?: string } | undefined
  >(undefined);
  current.current.active = active;
  current.current.layout = layout;
  current.current.selected = selected;
  current.current.playing = playing;
  current.current.frame = frame;
  useEffect(() => {
    current.current.generation += 1;
    operation.current = undefined;
    current.current.active = false;
    current.current.layout = [];
    current.current.selected = undefined;
    current.current.playing = false;
    current.current.pending = 0;
    current.current.closing = false;
    setPending(0);
    setActive(false);
    setError(undefined);
    setLayout([]);
    setSelected(undefined);
    setArenaPlaying(false);
    return () => {
      current.current.generation += 1;
    };
  }, [session, frame]);
  useEffect(() => {
    setPlayMode(playing && !menuOpen);
    return () => setPlayMode(false);
  }, [playing, menuOpen]);
  useEffect(
    () =>
      frame?.onArenaError?.((failure) => {
        const state = current.current;
        const closingReset =
          failure.phase === 'reset' &&
          operation.current?.phase === 'close' &&
          failure.operationId === operation.current.resetBeforeClose &&
          !state.active;
        if (
          state.frame !== frame ||
          !failure.operationId ||
          (!closingReset &&
            (failure.operationId !== operation.current?.id || failure.phase !== operation.current.phase))
        )
          return;
        if (closingReset) {
          delete operation.current!.resetBeforeClose;
          const message = 'Could not reset the arena. Try again.';
          setError(message);
          pushToast(message);
          return;
        }
        operation.current = undefined;
        if (failure.phase === 'play') {
          if (!state.active || !state.playing) return;
          state.frame?.setMode('edit');
          state.playing = false;
          setArenaPlaying(false);
          setPlaying(false);
          setError('Could not start the arena. Try again.');
        } else if (failure.phase === 'edit' && state.active && !state.playing) {
          setError('Could not update the arena. Try again.');
        } else if (failure.phase === 'reset' && state.active && !state.playing) {
          setError('Could not reset the arena. Try again.');
        } else if (failure.phase === 'close' && !state.active) {
          const message = 'Could not close the arena. Try again.';
          setError(message);
          pushToast(message);
        }
      }),
    [frame, setPlaying],
  );
  const send = (phase: 'edit' | 'play' | 'reset' | 'close', next: ArenaPlacement[]) => {
    const id = current.current.frame?.editorArena?.({ phase, layout: structuredClone(next) });
    operation.current = id ? { id, phase } : undefined;
  };
  const commit = (next: ArenaPlacement[]) => {
    // The bridge serializes the whole envelope; reserve both maximum identifier lengths.
    const envelope = {
      v: 1,
      id: 'x'.repeat(64),
      t: 'editor.arena',
      payload: { phase: 'reset', layout: next, operationId: 'x'.repeat(64) },
    };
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
    active,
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
      current.current.active = true;
      setActive(true);
      current.current.selected = enemy;
      setSelected(enemy);
      setError(undefined);
      send('edit', current.current.layout);
    },
    remove(id) {
      if (!current.current.frame || current.current.playing) return;
      current.current.closing = false;
      if (!current.current.active) {
        current.current.frame.setMode('edit');
        setPlaying(false);
        current.current.active = true;
        setActive(true);
      }
      commit(current.current.layout.filter((entry) => entry.id !== id));
    },
    play() {
      if (!current.current.frame || current.current.playing || current.current.pending > 0) return;
      current.current.generation += 1;
      setError(undefined);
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
      setError(undefined);
      current.current.frame.setMode('edit');
      send('reset', current.current.layout);
      current.current.playing = false;
      setArenaPlaying(false);
      setPlaying(false);
    },
    close(cancelPending = false) {
      if (!current.current.active && !current.current.closing) return;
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
      let resetBeforeClose: string | undefined;
      if (current.current.playing) {
        current.current.frame?.setMode('edit');
        send('reset', current.current.layout);
        resetBeforeClose = operation.current?.id;
        setPlaying(false);
      }
      send('close', current.current.layout);
      if (operation.current && resetBeforeClose) operation.current.resetBeforeClose = resetBeforeClose;
      current.current.active = false;
      current.current.playing = false;
      current.current.selected = undefined;
      setActive(false);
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
            current.current.active = false;
            setActive(false);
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
          disabled={disabled || arena.playing || !arena.active || arena.pending > 0}
          onClick={arena.play}
        >
          Play
        </GlassButton>
        <GlassButton size="sm" disabled={disabled || !arena.active || arena.pending > 0} onClick={arena.reset}>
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
