import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { stringify } from 'yaml';
import { BoundaryChecker } from '../../src/boundary/checker.js';
import { GitHubRequestError } from '../../src/github-request.js';
import { contextWith, fakeRequest } from '../helpers.js';

const repository = { owner: 'alice', name: 'instance', visibility: 'private' } as const;
const gamePath = 'games/castle-game';
const integrity = `sha512-${createHash('sha512').update('foo').digest('base64')}`;
const deprecated = 'Contact maintainer@example.org';
const base = {
  lockfileVersion: '9.0',
  importers: { [gamePath]: { dependencies: { foo: { specifier: '1.0.0', version: '1.0.0' } } } },
  packages: { 'foo@1.0.0': {} },
  snapshots: { 'foo@1.0.0': {} },
};
const head = {
  lockfileVersion: '9.0',
  importers: { [gamePath]: { dependencies: { foo: { specifier: '2.0.0', version: '2.0.0' } } } },
  packages: { 'foo@1.0.0': {}, 'foo@2.0.0': { resolution: { integrity }, deprecated } },
  snapshots: { 'foo@1.0.0': {}, 'foo@2.0.0': {} },
};
const encoded = (text: string) => ({
  content: Buffer.from(text).toString('base64'),
  encoding: 'base64',
  size: Buffer.byteLength(text),
});

it.each([
  ['valid base and registry', false, true, 'success'],
  ['missing base', true, true, 'failure'],
  ['unverified registry metadata', false, false, 'failure'],
] as const)('checks a game manifest and root lockfile with %s', async (_label, missing, verified, expected) => {
  const manifest = JSON.stringify({ dependencies: { foo: '2.0.0' } });
  const { request, calls } = fakeRequest(({ route, parameters }) => {
    if (route.endsWith('/check-runs') && route.startsWith('GET')) return { check_runs: [] };
    if (route.endsWith('/files'))
      return [
        { filename: `${gamePath}/package.json`, status: 'modified', sha: 'manifest' },
        { filename: 'pnpm-lock.yaml', status: 'modified', sha: 'lock' },
      ];
    if (route.endsWith('/git/blobs/{file_sha}'))
      return encoded(parameters.file_sha === 'manifest' ? manifest : stringify(head));
    if (route.endsWith('/pulls/{pull_number}')) return { base: { sha: 'base' }, head: { sha: 'head' } };
    if (route.endsWith('/contents/{path}')) {
      if (parameters.path === 'assets.lock.json') throw new GitHubRequestError('missing', 404);
      expect(parameters.ref).toBe('base');
      if (missing) throw new GitHubRequestError('missing', 404);
      return encoded(stringify(base));
    }
    if (route.startsWith('POST') && route.endsWith('/check-runs')) return {};
    throw new Error(`unexpected route ${route}`);
  });
  const context = contextWith(request);
  const checker = new BoundaryChecker({
    app: context.app,
    api: { activeRepositories: async () => [], piiTerms: async () => [] },
    blocklist: { load: async () => new Set() },
    registryFetch: async () =>
      new Response(
        JSON.stringify({
          name: 'foo',
          version: '2.0.0',
          deprecated,
          dist: { integrity: verified ? integrity : 'different' },
        }),
      ),
  });
  await checker.check({
    repository,
    pull: { number: 1, draft: true, headSha: 'head' },
    games: [{ gameId: 'game', path: gamePath }],
  });
  expect(
    calls.find(({ route }) => route.startsWith('POST') && route.endsWith('/check-runs'))?.parameters.conclusion,
  ).toBe(expected);
});
