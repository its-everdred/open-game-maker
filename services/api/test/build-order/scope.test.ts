import { describe, expect, it } from 'vitest';
import { requireGameBuildOrder } from '../../src/build-order/scope.js';

describe('build order game scope', () => {
  const owns = (id: string) => id === '10';
  it('accepts a feature whose every ticket belongs to the game', () => {
    expect(() =>
      requireGameBuildOrder(
        { repository: 'owner/repo', tickets: [{ number: 10, feature: 'forest' }] },
        'forest',
        owns,
        'owner/repo',
      ),
    ).not.toThrow();
  });
  it('rejects mixed, empty, malformed, and mismatched scopes', () => {
    for (const document of [
      {
        tickets: [
          { number: 10, feature: 'forest' },
          { number: 11, feature: 'forest' },
        ],
      },
      { tickets: [] },
      { tickets: [{ number: '10', feature: 'forest' }] },
      { tickets: [{ number: 10, feature: 'other' }] },
      {},
    ])
      expect(() =>
        requireGameBuildOrder({ repository: 'owner/repo', ...document }, 'forest', owns, 'owner/repo'),
      ).toThrow();
    expect(() =>
      requireGameBuildOrder(
        { repository: 'other/repo', tickets: [{ number: 10, feature: 'forest' }] },
        'forest',
        owns,
        'owner/repo',
      ),
    ).toThrow();
    expect(() =>
      requireGameBuildOrder({ tickets: [{ number: 10, feature: 'forest' }] }, 'forest', owns, 'owner/repo'),
    ).toThrow();
  });
});
