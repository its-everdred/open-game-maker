import { describe, expect, it } from 'vitest';

import { c06Pause } from '../../src/checks/c06-pause.js';
import { fakeContext } from '../fake-session.js';

describe('C6 pause-halts', () => {
  it('passes when the tick freezes on pause and moves on resume', async () => {
    expect((await c06Pause.run(fakeContext())).status).toBe('pass');
  });

  it('fails closed for an external game without an independent simulation probe', async () => {
    const result = await c06Pause.run(fakeContext({ manifest: { capabilities: ['external-game'] } }));
    expect(result).toMatchObject({ status: 'fail', detail: expect.stringContaining('probe') });
  });

  it('passes an external simulation probe that freezes and resumes', async () => {
    const result = await c06Pause.run(
      fakeContext({ manifest: { capabilities: ['external-game', 'external-state-probe'] } }),
    );
    expect(result).toMatchObject({ status: 'pass', detail: expect.stringContaining('external simulation') });
  });

  it('fails an external probe that does not advance after resume', async () => {
    const ctx = fakeContext({ manifest: { capabilities: ['external-game', 'external-state-probe'] } });
    const open = ctx.open;
    ctx.open = async (...args) => {
      const session = await open(...args);
      const text = session.text.bind(session);
      session.text = async () => ({ ...(await text()), state: { simulation: 0 } });
      return session;
    };
    const result = await c06Pause.run(ctx);
    expect(result).toMatchObject({ status: 'fail', detail: expect.stringContaining('did not advance') });
  });

  it('fails when the tick advances after pause', async () => {
    const result = await c06Pause.run(fakeContext({ ignoresPause: true }));
    expect(result).toMatchObject({ status: 'fail', detail: expect.stringContaining('while paused') });
  });
});
