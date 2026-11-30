import type { Envelope, HostToGame } from '@ogm/contracts';
import { beforeEach, expect, it, vi } from 'vitest';
import { boot } from './boot.js';
import { createCounterGame } from '../test/fixtures/counter-game.js';

const bridge = vi.hoisted(() => ({
  onMessage: undefined as ((message: Envelope<string, unknown>) => void) | undefined,
  send: vi.fn(),
}));
vi.mock('@ogm/iframe-bridge', () => ({
  openGameBridge: vi.fn((options: { onMessage: (message: Envelope<string, unknown>) => void }) => {
    bridge.onMessage = options.onMessage;
    return { ready: Promise.resolve(), send: bridge.send, close: vi.fn(), request: vi.fn() };
  }),
}));
let id = 0;
const message = <T extends HostToGame['t']>(t: T, payload: Extract<HostToGame, { t: T }>['payload']) =>
  ({ v: 1, id: `host-${++id}`, t, payload }) as Extract<HostToGame, { t: T }>;

beforeEach(() => {
  bridge.onMessage = undefined;
  bridge.send.mockReset();
});

it('runs only declared actions in edit mode', async () => {
  const game = createCounterGame().module;
  const action = vi.fn();
  const mount = game.mount;
  game.manifest.editorPanels = [{ id: 'arena', controls: [], actions: [{ id: 'enemy.clear', label: 'Clear' }] }];
  game.mount = async (...args) => ({ ...(await mount(...args)), editorAction: action });
  const pending = boot(game, { hostOrigin: 'https://app.test', headless: true });
  await vi.waitFor(() => expect(bridge.onMessage).toBeTypeOf('function'));
  bridge.onMessage!(message('hello', { protocol: 1, capabilities: [], mode: 'edit', build: 'draft', playerIndex: 0 }));
  const runtime = await pending;
  bridge.onMessage!(message('editor.action', { id: 'enemy.clear' }));
  bridge.onMessage!(message('editor.action', { id: 'enemy.spawn' }));
  bridge.onMessage!(message('mode.set', { mode: 'play' }));
  bridge.onMessage!(message('editor.action', { id: 'enemy.clear' }));
  expect(action).toHaveBeenCalledExactlyOnceWith('enemy.clear');
  expect(bridge.send.mock.calls.filter(([env]) => env.t === 'error')).toHaveLength(2);
  runtime.dispose();
});
