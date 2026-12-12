import { createGameFrame, type GameFrame } from '@gm/host';
import type { GameManifest } from '@ogm/contracts/game';

interface BrowserHost {
  frame: GameFrame;
  ready: GameManifest[];
  relays: unknown[];
  errors: unknown[];
  loads: string[];
  forge(): void;
}

declare global {
  interface Window {
    __host: BrowserHost;
  }
}

const ready: GameManifest[] = [];
const relays: unknown[] = [];
const errors: unknown[] = [];
const loads: string[] = [];
const query = new URLSearchParams(location.search);
const template = query.get('template');
const pointer = template === 'pointer';
const game =
  template === 'game-2d' || template === 'game-3d'
    ? {
        build: template === 'game-2d' ? ('published' as const) : ('test' as const),
        buildId: 'b1',
        gameId: template,
        mode: 'test' as const,
      }
    : {
        build: pointer ? (query.has('preview') ? ('test' as const) : ('published' as const)) : ('draft' as const),
        buildId: 'draft-1',
        gameId: template === 'menu' ? 'menu-game' : pointer ? 'pointer-game' : 'fixture',
        mode: 'play' as const,
      };
/** The menu game's title layout and first-frame hold, passed through from this page's query. */
function menuParams(): Record<string, string> {
  const query = new URLSearchParams(location.search);
  return Object.fromEntries(['controls', 'hold'].flatMap((key) => (query.has(key) ? [[key, query.get(key)!]] : [])));
}

const frame = createGameFrame({
  container: document.querySelector<HTMLElement>('#game')!,
  gamesOrigin: 'http://127.0.0.1:4174',
  gameId: game.gameId,
  buildId: game.buildId,
  ...(template === 'secure-draft' ? { draftGrant: 'draft-token' } : {}),
  ...(pointer && query.has('preview') ? { preview: true } : {}),
  build: game.build,
  mode: game.mode,
  playerIndex: 0,
  capabilities: [],
  ...(template === 'menu' ? { params: menuParams() } : {}),
  ...(pointer
    ? {
        params: Object.fromEntries(
          ['fit', 'nosuppress', 'scene'].filter((key) => query.has(key)).map((key) => [key, query.get(key)!]),
        ),
      }
    : {}),
  // The menu game keeps the host's default pad layout, the one its menus read.
  inputMapping:
    template === 'menu' ? undefined : { touch: 'stick', gamepad: { move: 'leftStick', jump: 'a', use: 'x' } },
  role: () => 'owner',
  onReady: (manifest) => ready.push(manifest),
  onAudioRelay: (payload) => relays.push(payload),
  onError: (failure) => errors.push(failure),
  onLoad: (event) => loads.push(event.t),
});

if (pointer) {
  let paused = false;
  let start = false;
  const menu = document.querySelector<HTMLButtonElement>('#pointer-menu')!;
  const toggle = () => {
    paused = !paused;
    menu.setAttribute('aria-pressed', String(paused));
    frame.send(paused ? 'lifecycle.pause' : 'lifecycle.resume', {});
  };
  menu.addEventListener('click', toggle);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !event.repeat) toggle();
  });
  const pollStart = () => {
    const pressed = navigator.getGamepads()?.[0]?.buttons[9]?.pressed ?? false;
    if (pressed && !start) toggle();
    start = pressed;
    requestAnimationFrame(pollStart);
  };
  requestAnimationFrame(pollStart);
}

window.__host = {
  frame,
  ready,
  relays,
  errors,
  loads,
  forge: () => {
    const iframe = document.createElement('iframe');
    iframe.hidden = true;
    iframe.src = 'http://127.0.0.1:4174/forger.html';
    document.body.append(iframe);
  },
};
