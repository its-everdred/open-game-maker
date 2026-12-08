import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsAccount } from './SettingsAccount';

vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: { user: { name: 'Kim', email: 'kim@example.test' } } }),
}));
vi.mock('../../lib/api/capability', () => ({
  useCapability: () => ({ data: { capability: 'creator', name: 'Kim' } }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Save used to sit beside a full-width field and overflow the card, so it only appears for an actual change.
it('offers Save only once the name has changed, and sends the new name', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ name: 'Alex' }));
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SettingsAccount />
    </QueryClientProvider>,
  );
  expect(screen.getByText('kim@example.test')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Save name' })).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Alex' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toEqual({ name: 'Alex' });
});
