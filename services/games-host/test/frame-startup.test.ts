import { expect, it } from 'vitest';
import { main } from '../src/index.js';

it('refuses a non-loopback bind address', () => {
  expect(() =>
    main({
      OGM_GAMES_BIND: '0.0.0.0',
      OGM_GAMES_PORT: '3400',
      OGM_GAMES_ROOT: '/unused',
      OGM_APP_ORIGIN: 'https://app.example.test',
      OGM_API_INTERNAL_URL: 'http://127.0.0.1:4300',
      OGM_ARTIFACT_PROOF_SECRET: 'test-artifact-proof-secret',
    }),
  ).toThrow('OGM_GAMES_BIND must be 127.0.0.1');
});

it.each([
  [
    'missing',
    () => {
      throw new Error('sensitive internal path');
    },
  ],
  ['empty', () => ' \n'],
  ['oversized', () => 'x'.repeat(4 * 1024 * 1024 + 1)],
])('fails startup when the frame runtime is %s', (_label, readRuntime) => {
  const environment = {
    OGM_GAMES_PORT: '3400',
    OGM_GAMES_ROOT: '/unused',
    OGM_APP_ORIGIN: 'https://app.example.test',
    OGM_API_INTERNAL_URL: 'http://127.0.0.1:4300',
    OGM_ARTIFACT_PROOF_SECRET: 'test-artifact-proof-secret',
  };
  expect(() => main(environment, { readRuntime })).toThrow('games-host frame runtime bundle is unavailable or invalid');
  try {
    main(environment, { readRuntime });
  } catch (error) {
    expect((error as Error).message).not.toContain('sensitive internal path');
    expect((error as Error).message).not.toContain(environment.OGM_ARTIFACT_PROOF_SECRET);
  }
});
