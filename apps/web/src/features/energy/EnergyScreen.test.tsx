import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { EnergyView } from '@ogm/contracts/browser';

import { queryClient } from '../../app/query';
import { energyRefusalText } from './api';
import { parseLimits } from './EnergyAdmin';
import { EnergyScreen } from './EnergyScreen';

const baseView: EnergyView = {
  level: 'healthy',
  preference: 'balanced',
  windows: [
    { window: 'day', usedPercent: 25, resetsAt: '2026-11-09T08:00:00.000Z' },
    { window: 'week', usedPercent: null, resetsAt: '2026-11-09T08:00:00.000Z' },
    { window: 'month', usedPercent: null, resetsAt: '2026-12-01T08:00:00.000Z' },
  ],
  services: [
    { service: 'voice', usedPercent: null },
    { service: 'images', usedPercent: null },
  ],
  sources: [],
};
// Readings as the NUC reported them on 2026-11-22: Claude fresh, Codex stale, ElevenLabs fresh.
const sources: EnergyView['sources'] = [
  {
    id: 'claude:seven_day',
    label: 'Claude',
    usedPercent: 53,
    resetsAt: '2026-11-27T09:00:00.000Z',
    basis: 'reported',
    observedAt: '2026-11-22T22:07:20.000Z',
    stale: false,
  },
  {
    id: 'codex:codex:primary',
    label: 'Codex',
    usedPercent: null,
    resetsAt: '2026-11-25T16:28:48.000Z',
    basis: 'unknown',
    observedAt: '2026-11-22T05:07:24.000Z',
    stale: true,
  },
  { id: 'fal', label: 'fal', usedPercent: 20, resetsAt: null, basis: 'estimate', observedAt: null, stale: false },
];

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

function serve(role: 'admin' | 'none', view: EnergyView = baseView) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/v1', '');
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method ?? 'GET', path, body });
    if (path === '/me') return Response.json({ platformRole: role });
    if (path === '/energy/preference') return Response.json({ ...view, preference: body.preference });
    return Response.json(view);
  });
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <EnergyScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return calls;
}

describe('EnergyScreen', () => {
  it('keeps Back available while resources load or fail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <EnergyScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Loading…')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible();
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Unavailable');
    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible();
  });

  it('offers sign-in instead of navigating when fresh proof is required', async () => {
    const assign = vi.spyOn(window, 'dispatchEvent');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ error: 'fresh_sign_in_required' }, { status: 401 })),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <EnergyScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('link', { name: 'Sign in again' })).toHaveAttribute(
      'href',
      '/signin?next=%2F&reauth=1',
    );
    expect(assign).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ogm:fresh-sign-in-required' }));
    assign.mockRestore();
  });
  it('shows a player status and percentages, never dollars, and keeps unknown as unknown', async () => {
    serve('none');
    expect(await screen.findByRole('heading', { name: 'Minerals and Gas: Healthy' })).toBeVisible();
    const page = document.body.textContent ?? '';
    expect(page).toMatch(/Today75% left/);
    expect(page).toMatch(/Voice ?Unknown/);
    expect(page).not.toContain('$');
    expect(screen.queryByRole('form', { name: 'Resource limits' })).not.toBeInTheDocument();
  });

  it('lists each provider reading with its reset and basis, and a stale one as unknown with its age', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-22T22:10:00.000Z') });
    serve('none', { ...baseView, sources });
    await screen.findByRole('heading', { name: 'Minerals and Gas: Healthy' });
    const lines = screen.getAllByRole('listitem').map((item) => item.textContent?.trim());
    expect(lines.indexOf('Minerals')).toBeLessThan(lines.findIndex((line) => line?.startsWith('Claude')));
    expect(lines.indexOf('Gas')).toBeGreaterThan(lines.findIndex((line) => line?.startsWith('Codex')));
    expect(lines).toContainEqual(expect.stringMatching(/^Today75% left.*estimate$/));
    expect(lines).toContainEqual(expect.stringMatching(/^Claude47% left.*resets Nov 27.* · reported$/));
    // The stale 97 % is not shown as a share: it reads Unknown with its age, never 0 % or 100 % left.
    expect(lines).toContainEqual(expect.stringMatching(/^CodexUnknown.*resets Nov 25.* · unknown · 17 h old$/));
    expect(lines).toContainEqual(expect.stringMatching(/^fal80% left.*estimate$/));
    expect(document.body.textContent).not.toContain('$');
    vi.useRealTimers();
  });

  it('saves the Save / Balanced / Best preference', async () => {
    const calls = serve('none');
    expect(await screen.findByRole('radio', { name: 'Balanced' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Save resources' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Save resources' })).toBeChecked());
    expect(calls).toContainEqual({ method: 'PUT', path: '/energy/preference', body: { preference: 'save' } });
  });

  it('renders fractional reported usage without floating-point artifacts', async () => {
    serve('none', { ...baseView, sources: [{ ...sources[0]!, usedPercent: 94.8 }] });
    expect(await screen.findByText('5.2% left')).toBeVisible();
  });

  it('treats a stale provider percentage as unknown in the breakdown and ring', async () => {
    const staleSource = { ...sources[0]!, usedPercent: 90, stale: true };
    const view = { ...baseView, sources: [staleSource] };
    serve('none', view);
    await screen.findByRole('heading', { name: 'Minerals and Gas: Healthy' });
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toContainEqual(
      expect.stringMatching(/^ClaudeUnknown/),
    );
    const { energyLeftPercent } = await import('./api');
    expect(energyLeftPercent(view)).toBeNull();
  });

  // The limits form and costs moved to the admin dashboard (/admin/energy); settings shows an admin the player view.
  it('keeps limits and dollars off the settings screen, even for an admin', async () => {
    const calls = serve('admin');
    await screen.findByRole('heading', { name: 'Minerals and Gas: Healthy' });
    expect(screen.queryByRole('form', { name: 'Resource limits' })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('$');
    expect(calls.map(({ path }) => path)).not.toContain('/energy/admin');
  });
});

describe('energy limits and refusals', () => {
  it('treats blank as no limit and refuses anything that is not a dollar amount', () => {
    const blank = { day: '', week: '', month: '', voice: '', images: '' };
    expect(parseLimits({ ...blank, month: '0.5' })).toEqual({
      ...blank,
      day: null,
      week: null,
      voice: null,
      images: null,
      month: 500_000,
    });
    expect(parseLimits({ ...blank, day: '-1' })).toBeNull();
    expect(parseLimits({ ...blank, day: 'lots' })).toBeNull();
  });

  it('explains an Energy refusal in terms of the build', () => {
    expect(energyRefusalText('week')).toBe('This build exceeds the overall build budget this week.');
    expect(energyRefusalText(undefined)).toBeUndefined();
  });
});

describe('weekly job Energy', () => {
  it('labels game and edit counts as interim limits', async () => {
    serve('none', {
      ...baseView,
      weeklyJobs: {
        newGames: { limit: 2, remaining: 1 },
        edits: { limit: 20, remaining: 18 },
        resetsAt: '2026-11-30T08:00:00.000Z',
      },
    });
    expect(await screen.findByText('Interim new-game limit')).toBeVisible();
    expect(screen.getByText('Interim edit limit')).toBeVisible();
  });
  it('uses the tightest interim job allowance for the launch ring', async () => {
    const { energyLeftPercent } = await import('./api');
    expect(
      energyLeftPercent({
        ...baseView,
        weeklyJobs: {
          newGames: { limit: 2, remaining: 1 },
          edits: { limit: 20, remaining: 2 },
          resetsAt: '2026-11-09T08:00:00.000Z',
        },
      }),
    ).toBe(10);
  });

  it('shows an exhausted zero limit and ignores unlimited job buckets', async () => {
    const { displayEnergyLevel, energyLeftPercent } = await import('./api');
    const weeklyJobs = {
      newGames: { limit: null, remaining: null },
      edits: { limit: 0, remaining: 0 },
      resetsAt: '2026-11-09T08:00:00.000Z',
    };
    expect(energyLeftPercent({ ...baseView, weeklyJobs })).toBe(0);
    expect(displayEnergyLevel({ ...baseView, weeklyJobs })).toBe('critical');
    expect(
      displayEnergyLevel({
        ...baseView,
        level: 'critical',
        weeklyJobs: { ...weeklyJobs, edits: { limit: 20, remaining: 20 } },
      }),
    ).toBe('critical');
    expect(energyLeftPercent({ ...baseView, weeklyJobs: { ...weeklyJobs, edits: weeklyJobs.newGames } })).toBeNull();
  });
});
