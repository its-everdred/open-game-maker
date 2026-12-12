import { afterEach, expect, it, vi } from 'vitest';

import { sourceNote } from './EnergyWindows';

afterEach(() => vi.unstubAllEnvs());

it('shows a provider reset time in the viewer’s time zone', () => {
  vi.stubEnv('TZ', 'UTC');
  const source = {
    id: 'claude:seven_day',
    label: 'Claude',
    usedPercent: 53,
    resetsAt: '2026-11-27T09:00:00.000Z',
    basis: 'reported' as const,
    observedAt: null,
    stale: false,
  };
  const expectedReset = (timeZone: string) =>
    new Intl.DateTimeFormat(undefined, {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(new Date(source.resetsAt));
  const note = sourceNote(source);

  expect(note).toContain(`resets ${expectedReset('UTC')}`);
  expect(note).toContain('reported');

  vi.stubEnv('TZ', 'America/Los_Angeles');
  const pacificNote = sourceNote(source);
  expect(pacificNote).toContain(`resets ${expectedReset('America/Los_Angeles')}`);
});
