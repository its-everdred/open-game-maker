import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const launch = vi.hoisted(() => vi.fn());
vi.mock('@ogm/gm-verify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ogm/gm-verify')>()),
  acquireSlot: async () => ({ release() {} }),
  launch,
}));

import { command } from '../src/commands/qa/games-cache.js';

it('allows the configured games host to load art during the cache measurement', async () => {
  const home = mkdtempSync(join(tmpdir(), 'games-cache-launch-'));
  const env = join(home, '.config/ogm/env');
  mkdirSync(env, { recursive: true });
  writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
  writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
  const newContext = vi.fn().mockRejectedValueOnce(new Error('stop after launch'));
  launch.mockResolvedValueOnce({ newContext, close: vi.fn() });

  await expect(
    command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: true,
        limit: 10,
        fields: null,
        out() {},
        err() {},
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { game: 'blobs' },
    ),
  ).rejects.toThrow('stop after launch');
  expect(launch).toHaveBeenCalledWith(expect.any(Boolean), false, true, [
    '--disable-features=LocalNetworkAccessChecks',
  ]);
});
