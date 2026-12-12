import { expect, it, vi } from 'vitest';

import { GitHubRequestError } from '../src/github-request.js';
import type { OperationContext } from '../src/ops/context.js';
import { updateAssetAllowlist } from '../src/ops/update-asset-allowlist.js';

it('commits a game decision and the corresponding allowlist change together', async () => {
  const request = vi.fn(async (route: string, _args: Record<string, unknown> = {}) => {
    if (route.includes('/git/ref/')) return { data: { object: { sha: 'base' } } };
    if (route.includes('/contents/')) throw new GitHubRequestError('missing', 404);
    if (route.includes('/git/commits/{commit_sha}')) return { data: { tree: { sha: 'tree' } } };
    if (route.includes('/git/trees')) return { data: { sha: 'tree2' } };
    if (route.endsWith('/git/commits')) return { data: { sha: 'commit' } };
    if (route.includes('/git/refs/')) return { data: {} };
    throw new Error(`unexpected ${route}`);
  });
  const context = {
    repos: { resolve: async () => ({ owner: 'owner', name: 'repo', visibility: 'private', path: 'games/sample' }) },
    app: { forOwner: async () => ({ request }), identity: async () => ({ name: 'bot', email: 'bot@example.test' }) },
    gate: { evaluate: async () => ({ allowed: true, reasons: [] }) },
  } as unknown as OperationContext;
  const decision = {
    id: 't1:pack/track@1',
    state: 'allowed' as const,
    at: '2026-12-11T20:00:00.000Z',
    decidedBy: 'creator',
    note: 'Good for the menu',
    sourceCard: 'review-42',
  };
  const result = await updateAssetAllowlist(
    {
      kind: 'update_asset_allowlist',
      gameId: 'game',
      additions: [{ id: decision.id, addedBy: 'creator', note: decision.note }],
      removals: [],
      decisions: [decision],
      includeDecisions: true,
    },
    context,
  );
  expect(result).toMatchObject({ ok: true, decisions: { version: 1, assets: [decision] } });
  const tree = request.mock.calls.find(([route]) => route.includes('/git/trees'))?.[1].tree as { path: string }[];
  expect(tree.map(({ path }) => path)).toEqual(['docs/sample/assets.allow.json', 'docs/sample/assets.decisions.json']);
});
