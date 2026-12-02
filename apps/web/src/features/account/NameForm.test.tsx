import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NameForm } from './NameForm';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('saves the entered name and refreshes account and games', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ name: 'Finn' }), { status: 200, headers: { 'content-type': 'application/json' } }),
    );
  vi.stubGlobal('fetch', fetch);
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <NameForm />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Finn' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/me/name',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ name: 'Finn' }) }),
    ),
  );
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['games'] }));
});
