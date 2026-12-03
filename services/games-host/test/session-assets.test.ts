import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { markComplete } from '../src/layout.js';
import { createApp } from '../src/server.js';

it('requires a session on game and shared asset requests and rechecks each request', async () => {
  const root = await mkdtemp(join(tmpdir(), 'games-session-'));
  try {
    const build = join(root, 'game', 'build');
    await mkdir(build, { recursive: true });
    await writeFile(join(build, 'index.html'), 'game');
    await markComplete(build);
    await mkdir(join(root, '_a'));
    const name = `${'a'.repeat(64)}.png`;
    await writeFile(join(root, '_a', name), 'asset');
    let allowed = true;
    const authorize = vi.fn(async (_request, cookie) => cookie === 'session=valid' && allowed);
    const host = createApp({
      root,
      appOrigin: 'https://app.example.test',
      workerScript: join(root, 'worker.js'),
      version: 'test',
      authorize,
    });
    for (const path of ['/g/game/build/', `/a/${name}`]) {
      expect((await host.request(path)).status).toBe(401);
      expect((await host.request(path, { headers: { cookie: 'session=valid' } })).status).toBe(200);
    }
    allowed = false;
    expect((await host.request(`/a/${name}`, { headers: { cookie: 'session=valid' } })).status).toBe(404);
    expect(authorize).toHaveBeenCalledTimes(3);

    allowed = true;
    const [valid, other] = await Promise.all([
      host.request(`/a/${name}`, { headers: { cookie: 'session=valid' } }),
      host.request(`/a/${name}`, { headers: { cookie: 'session=other' } }),
    ]);
    expect(valid.status).toBe(200);
    expect(other.status).toBe(404);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
