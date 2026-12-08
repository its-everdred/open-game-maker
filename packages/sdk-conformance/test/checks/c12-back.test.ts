import { describe, expect, it } from 'vitest';

import { c12Back } from '../../src/checks/c12-back.js';
import { fakeContext } from '../fake-session.js';

const manifest = {
  modes: [{ id: 'vs', label: 'VS', tap: 'Online VS>Start' }],
  screens: [{ id: 'settings', tap: 'Settings' }],
};

describe('C12 back-on-screens', () => {
  it('passes when each screen before play asks for Back, and closes every session', async () => {
    const ctx = fakeContext({ manifest });
    expect(await c12Back.run(ctx)).toMatchObject({ status: 'pass', detail: 'Back on 2 screen(s)' });
    expect(ctx.sessions.every((session) => session.closed)).toBe(true);
  });

  it('fails the screen that strands the player and names it, the game and the build', async () => {
    const result = await c12Back.run(fakeContext({ manifest, noBackAfter: 'Online VS' }));
    expect(result).toMatchObject({ status: 'fail', detail: '"Online VS" has no Back (game Fake, build test)' });
  });

  it('is unchecked, never a pass, when the manifest names no screen', async () => {
    expect((await c12Back.run(fakeContext())).status).toBe('unchecked');
  });
});
