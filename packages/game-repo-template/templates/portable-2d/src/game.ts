import { boot, type BuildKind } from '@gm/sdk/core';
import { createMenu, type Menu, type MenuItem } from '@gm/sdk/menu';
import type { MiniCanvas, MiniContext } from '@gm/sdk/mini';
import { createScores } from '@gm/sdk/scores';
import type { ActionFrame, GameManifest, GameModule, SaveData } from '@ogm/contracts';
import { z } from 'zod';

import definition from '../gm.manifest.json';
import { paintBoard } from './display/board.js';
import {
  initialRelay,
  relayScore,
  restoreRelay,
  stepRelay,
  type Direction,
  type Move,
  type RelayState,
} from './sim/relay.js';

const manifest = definition as GameManifest;
const designSchema = z.object({});
const board = 'relay';
type Design = z.infer<typeof designSchema>;
type Cue = 'relay' | 'complete';

type Presentation = {
  menu: HTMLElement | MiniCanvas;
  context: MiniContext;
  font: string;
  signalFrame(): void;
  showBoard(visible: boolean): void;
  cue(name: Cue): void;
  attachBrowserInput?: Parameters<Awaited<ReturnType<typeof boot<Design, RelayState>>>['attachInput']>[0];
  onResize?(draw: () => void): void;
  dispose(): void;
};

function directionFrom(value: ActionFrame['actions'][string] | undefined): Direction | undefined {
  if (typeof value !== 'object' || value === null) return;
  const { x, y } = value;
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.5) return;
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

export async function runGame(presentation: Presentation, options?: { build?: BuildKind; hostOrigin?: string }) {
  let state = initialRelay();
  let lastDirection: Direction | undefined;
  let heldPulse = false;
  let paused = false;
  let disposed = false;
  let menu: Menu<MenuItem> | undefined;
  let activeScreen: 'stage' | 'scores' = 'stage';
  let latestView = 0;
  let scoreNotice = '';
  let advance = (_frame: ActionFrame) => {};
  let draw = () => {};

  const game: GameModule<Design, RelayState> = {
    manifest,
    designSchema,
    controls: [],
    async mount(host, _design, save) {
      if (save?.saveSchemaVersion === 1) state = restoreRelay(save.data);
      const scores = createScores(host, { boards: manifest.scoreboards });
      const serialize = (): SaveData<RelayState> => ({ saveSchemaVersion: 1, data: { ...state } });

      const showMenu = (title: string, items: readonly MenuItem[], onBack?: () => void) => {
        menu?.dispose();
        presentation.showBoard(false);
        host.controls?.set({ layout: 'menu' });
        menu = createMenu({ root: presentation.menu, title, items, rootScreen: onBack === undefined, onBack });
      };

      const showScores = () => {
        activeScreen = 'scores';
        const lookup = ++latestView;
        showMenu('HOUSEHOLD SCORES', [{ label: 'BACK', primary: true, onSelect: showStage }], showStage);
        void scores.top(board, { scope: 'household', limit: 3 }).then(
          (rows) => {
            if (disposed || lookup !== latestView) return;
            const title = rows.length ? 'HOUSEHOLD SCORES' : 'NO SCORES YET';
            showMenu(
              title,
              [
                ...rows.map((row, index) => ({
                  label: `${index + 1}. ${row.value}`,
                  disabled: true,
                  onSelect: () => {},
                })),
                { label: 'BACK', primary: true, onSelect: showStage },
              ],
              showStage,
            );
          },
          () => {
            if (!disposed && lookup === latestView)
              showMenu('SCORES UNAVAILABLE', [{ label: 'BACK', primary: true, onSelect: showStage }], showStage);
          },
        );
      };

      const begin = () => {
        scoreNotice = '';
        state = initialRelay('run');
        showStage();
        host.events.emit('checkpoint', {});
      };

      function showStage() {
        activeScreen = 'stage';
        latestView++;
        if (state.stage === 'run') {
          menu?.dispose();
          menu = undefined;
          presentation.showBoard(true);
          host.controls?.set({ layout: 'gameplay' });
          paintBoard(presentation.context, state, presentation.font);
        } else if (state.stage === 'title') {
          showMenu('LATCHLIGHT', [
            { label: 'BEGIN', primary: true, onSelect: begin },
            { label: 'SCORES', onSelect: showScores },
          ]);
        } else {
          showMenu(`SIGNAL SENT - ${relayScore(state)}${scoreNotice}`, [
            { label: 'SCORES', primary: true, onSelect: showScores },
            { label: 'TRY AGAIN', onSelect: begin },
          ]);
        }
      }

      function commit(move: Move) {
        const next = stepRelay(state, move);
        if (next === state) return;
        const lit = next.lit !== state.lit;
        state = next;
        if (lit) presentation.cue(state.stage === 'result' ? 'complete' : 'relay');
        if (state.stage === 'result') {
          const result = state;
          showStage();
          void scores.submit(board, { value: relayScore(result) }).then(
            ({ status }) => {
              if (disposed || state !== result) return;
              scoreNotice = status === 'pending' ? ' PENDING' : status === 'test' ? ' TEST' : '';
              if (activeScreen === 'stage') showStage();
            },
            () => {
              if (disposed || state !== result) return;
              scoreNotice = '';
            },
          );
        } else {
          draw();
        }
        if (lit) host.events.emit('checkpoint', {});
      }

      advance = (frame) => {
        if (frame.playerIndex !== 0 || paused) return;
        const direction = directionFrom(frame.actions.move);
        const pulse = frame.actions.pulse === true;
        if (direction && direction !== lastDirection) commit(direction);
        if (pulse && !heldPulse) commit('pulse');
        lastDirection = direction;
        heldPulse = pulse;
      };
      draw = () => {
        if (state.stage === 'run' && activeScreen === 'stage')
          paintBoard(presentation.context, state, presentation.font);
      };
      showStage();
      return {
        pause() {
          paused = true;
        },
        resume() {
          paused = false;
          lastDirection = undefined;
          heldPulse = false;
        },
        dispose() {
          disposed = true;
          menu?.dispose();
          presentation.dispose();
        },
        applyDesign: () => 'live',
        serialize,
        restore(restored) {
          state = restored.saveSchemaVersion === 1 ? restoreRelay(restored.data) : initialRelay();
          scoreNotice = '';
          showStage();
        },
        qa: {
          invariants: () => [
            { name: 'relay state is valid', ok: JSON.stringify(restoreRelay(state)) === JSON.stringify(state) },
          ],
        },
        net: {
          spawn() {},
          despawn() {},
          snapshot: () => ({ tick: 0, state: { ...state } }),
          applySnapshot(snapshot) {
            state = restoreRelay(snapshot.state);
          },
          hud: () => ({ relays: state.lit }),
        },
      };
    },
  };

  const runtime = await boot(game, options);
  if (presentation.attachBrowserInput) runtime.attachInput(presentation.attachBrowserInput);
  runtime.onStep((_dt, frames) => {
    for (const frame of frames) advance(frame);
  });
  presentation.onResize?.(() => draw());
  presentation.signalFrame();
  return runtime;
}
