import type { CommitOp } from '@ogm/contracts';
import { describe, expect, it, vi } from 'vitest';

import { CommitUnavailable, HttpCommitClient } from '../src/releases/commit-client.js';

const operation: CommitOp = {
  kind: 'release',
  gameId: 'g_1',
  sha: 'a'.repeat(40),
  semver: '1.0.0',
  changelog: 'Updates',
};

describe('release commit client', () => {
  it('posts a validated operation with the service token', async () => {
    const fetcher = vi.fn(async () => Response.json({ ok: true, sha: 'b'.repeat(40) }));
    const client = new HttpCommitClient('http://127.0.0.1:4301', 'secret-token', fetcher);

    await expect(client.execute(operation)).resolves.toEqual({ ok: true, sha: 'b'.repeat(40) });
    const [url, request] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe('http://127.0.0.1:4301/internal/commit');
    expect(request.headers).toMatchObject({ authorization: 'Bearer secret-token' });
    expect(JSON.parse(request.body as string)).toEqual(operation);
  });

  it('turns transport failures into an unavailable error', async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 503 }));
    const client = new HttpCommitClient('http://127.0.0.1:4301', 'secret-token', fetcher, [0, 0]);

    await expect(client.execute(operation)).rejects.toBeInstanceOf(CommitUnavailable);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  // og#1641: one GitHub 500 inside the commit service failed a Blobs publish that had passed every check.
  it('asks again when the service answers a 5xx, and returns the later result', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ ok: true, sha: 'b'.repeat(40) }));
    const client = new HttpCommitClient('http://127.0.0.1:4301', 'secret-token', fetcher, [0, 0]);

    await expect(client.execute(operation)).resolves.toEqual({ ok: true, sha: 'b'.repeat(40) });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('never repeats a create_game, a lost response or a 4xx, which may have taken effect or will not change', async () => {
    const create: CommitOp = {
      kind: 'create_game',
      gameId: 'g_1',
      slug: 'blobs',
      templateRef: 't_1',
      visibility: 'private',
    };
    for (const [op, answer] of [
      [create, async () => new Response(null, { status: 502 })],
      [operation, async () => Promise.reject(new Error('socket hang up'))],
      [operation, async () => new Response(null, { status: 400 })],
    ] as const) {
      const fetcher = vi.fn(answer);
      const client = new HttpCommitClient('http://127.0.0.1:4301', 'secret-token', fetcher, [0, 0]);
      await expect(client.execute(op)).rejects.toBeInstanceOf(CommitUnavailable);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });
});
