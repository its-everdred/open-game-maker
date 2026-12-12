/**
 * `gm run`'s host frame: the play screen's chrome around a local build, mounted through `@gm/host` as the app mounts a
 * game, so the touch overlay, viewport tracking and bridge are the app's own. The styles are the app's own stylesheets,
 * bundled in at build time; the markup copies `PlatformHud`'s Pause and the studio menu button from
 * apps/web, so keep it in step with them.
 */
import { createGameFrame } from '@gm/host';
import type { ActionFrame } from '@ogm/contracts/input';
import type { GameManifest, GmTestHooks } from '@ogm/contracts/game';
import { profileSchema } from '@ogm/contracts/portable';

import '../../../apps/web/src/tokens.css';
import '../../../apps/web/src/glass-tokens.css';
import '../../../apps/web/src/components/glass/glass.css';
import '../../../apps/web/src/app/chrome.css';
import '../../../apps/web/src/routes/game/game.css';
import '../../../apps/web/src/routes/game/game-prototype.css';

import { profileState } from './profile-state.js';

const query = new URLSearchParams(location.search);
/* The local build's URL: its origin stands in for the games origin and its query goes on to the game. */
const games = new URL(query.get('games')!);
const build = query.get('published') === '1' ? 'published' : 'test';
const replayEnabled = games.searchParams.get('replay') === '1';
const profile = profileSchema.safeParse(query.get('verify-profile'));
const saves = query.get('verify-save') === '1';
const scores = query.get('verify-score') === '1';
const state = profile.success
  ? profileState({
      profile: profile.data,
      game: query.get('verify-game') ?? 'local',
      saves,
      scores,
      onError: reportHostError,
    })
  : undefined;

type ReplayFrameBridge = {
  advanceTime(ms: number): Promise<unknown>;
  inject(frame: ActionFrame): Promise<unknown>;
  renderAt(ms: number): Promise<unknown>;
  restore(state: unknown, tick?: number): Promise<unknown>;
  setSeed(seed: number, state?: { seed: number; state: number }): Promise<unknown>;
  text(): Promise<ReturnType<GmTestHooks['renderGameToText']>>;
};

const back = document.querySelector<HTMLButtonElement>('.studio-back-button')!;
const pause = document.querySelector<HTMLButtonElement>('.platform-pause')!;
let backEnabled = false;
let firstFrame = false;
let paused = false;
let changingPause = false;
const updateBack = () => {
  back.hidden = !firstFrame || !backEnabled;
};
const frame = createGameFrame({
  container: document.querySelector<HTMLElement>('#game')!,
  gamesOrigin: games.origin,
  gameId: 'local',
  buildId: 'local',
  build,
  params: { ...Object.fromEntries(games.searchParams), capture: '1', tier: query.get('tier') ?? 'mobile' },
  mode: 'play',
  playerIndex: 0,
  capabilities: ['host.back', ...(state && scores ? ['host.scores'] : [])],
  startupHold: state !== undefined && saves,
  onSaveWrite: state?.write,
  onSystemButton: state
    ? (button) => {
        if (button === 'pause') void togglePause().catch(reportHostError);
      }
    : undefined,
  role: () => 'owner',
  onReady: (manifest) => {
    void finishReady(manifest).catch(reportHostError);
  },
  onLoad: (event) => {
    if (event.t === 'load.frame') {
      firstFrame = true;
      updateBack();
    }
  },
  onError: () => {
    firstFrame = false;
    updateBack();
  },
});

async function finishReady(manifest: GameManifest): Promise<void> {
  await state?.ready(manifest, frame);
  Reflect.set(window, '__gmBootReady', true);
  if (!replayEnabled) return;
  const request = frame.request.bind(frame);
  const replay: ReplayFrameBridge = {
    advanceTime: (ms) => request('test.advanceTime', { ms }),
    inject: (action) => request('test.inject', action),
    renderAt: (ms) => request('test.renderAt', { ms }),
    restore: (state, tick) => request('test.restore', { save: { saveSchemaVersion: 1, data: state }, tick }),
    setSeed: (seed, state) => request('test.setSeed', { seed, ...(state ? { state } : {}) }),
    text: () => request('test.renderGameToText', {}) as Promise<ReturnType<GmTestHooks['renderGameToText']>>,
  };
  Reflect.set(window, '__ogmReplayFrame', replay);
}

function reportHostError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  Reflect.set(window, '__gmBootError', message);
  console.error(message);
}

async function togglePause(): Promise<void> {
  if (!state || !Reflect.get(window, '__gmBootReady') || changingPause) return;
  changingPause = true;
  try {
    if (!paused) await state.suspend(frame);
    frame.send(paused ? 'lifecycle.resume' : 'lifecycle.pause', {});
    paused = !paused;
    pause.textContent = paused ? 'Resume' : 'Pause';
  } finally {
    changingPause = false;
  }
}

state?.scores(frame);
if (state) {
  pause.addEventListener('click', () => void togglePause().catch(reportHostError));
  window.addEventListener('pagehide', () => state.dispose(), { once: true });
}

frame.on('host.back', (state) => {
  backEnabled = state.enabled;
  updateBack();
  back.setAttribute('aria-label', state.label ?? 'Back');
});
back.addEventListener('click', () => frame.send('navigation.back', {}));
frame.on('host.root', () => location.reload());
