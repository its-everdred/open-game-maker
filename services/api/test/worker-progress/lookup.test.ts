import { describe, expect, it, vi } from 'vitest';
import { createTicketLookup } from '../../src/worker-progress/lookup.js';

describe('new ticket lookup', () => {
  it('coalesces reads and retains the authoritative game labels', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ state: 'open', title: 'A live ticket', labels: [{ name: 'game:forest' }] })),
      );
    const read = createTicketLookup('token', fetcher);
    const repo = { owner: 'owner', name: 'shared' };
    const [first, second] = await Promise.all([read(repo, '12'), read(repo, '12')]);
    expect(first).toMatchObject({ ticket: '12', labels: ['game:forest'] });
    expect(second).toEqual(first);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('rechecks live access even when a prior open ticket result is cached', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ state: 'open', title: 'Live', labels: [{ name: 'game:forest' }] })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ state: 'closed', title: 'Live', labels: [] })));
    const read = createTicketLookup('token', fetcher);
    const repo = { owner: 'owner', name: 'shared' };
    expect(await read(repo, '12')).toMatchObject({ ticket: '12' });
    expect(await read(repo, '12')).toMatchObject({ ticket: '12' });
    expect(await read(repo, '12', { fresh: true })).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
