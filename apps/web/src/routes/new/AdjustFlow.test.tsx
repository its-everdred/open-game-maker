import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import { NewGameScreen } from './NewGameScreen';

const calls = vi.hoisted(() => ({
  inventory: vi.fn().mockResolvedValue([]),
  save: vi.fn().mockResolvedValue(undefined),
  admit: vi.fn().mockResolvedValue({ kind: 'accepted' }),
}));
vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: null }) }));
vi.mock('../../lib/api/client', () => ({ api: vi.fn().mockResolvedValue({}), ApiError: class extends Error {} }));
vi.mock('./useCreateGame', () => ({ useCreateGame: () => async () => 'game' }));
vi.mock('./adjust-inventory', () => ({ loadAdjustInventory: calls.inventory }));
vi.mock('./adjust-save', () => ({
  saveAdjustSelection: calls.save,
  emptyAdjustSaveState: () => ({ added: new Set(), removed: new Set() }),
}));
vi.mock('./FontsStep', () => ({ FontsStep: () => <div>Fonts</div> }));
vi.mock('./SoundStep', () => ({ SoundStep: () => <div>Sound</div> }));
vi.mock('./AdjustAssetGrid', () => ({
  AdjustAssetGrid: ({ onPreview }: { onPreview(asset: { id: string }): void }) => (
    <button onClick={() => onPreview({ id: 'hero' })}>Preview hero</button>
  ),
}));
vi.mock('./adjust-catalog', () => ({ fetchAdjustUsage: async () => 0, fetchAdjustMatches: async () => ['pack'] }));
vi.mock('../catalogue/api', () => ({ cataloguePacks: async () => ({ packs: [] }) }));
vi.mock('../catalogue-detail/CatalogueDetailScreen', () => ({
  CatalogueDetailScreen: ({ onBack }: { onBack(): void }) => <button onClick={onBack}>Close preview</button>,
}));
vi.mock('../../features/scope-chat/admit', () => ({ admissionRefusal: () => undefined, admitNewGame: calls.admit }));
vi.mock('./catalog', () => ({
  useCatalog: () => ({ data: [] }),
  styleChoices: () => [
    {
      id: 'set',
      label: 'Set',
      familyId: 'iso',
      views: [],
      packs: [{ id: 'pack', name: 'Pack', thumbnailUrl: null, aiGenerated: false }],
    },
  ],
  adjustStyleChoices: () => [
    {
      id: 'set',
      label: 'Set',
      familyId: 'iso',
      views: [],
      packs: [{ id: 'pack', name: 'Pack', thumbnailUrl: null, aiGenerated: false }],
    },
  ],
}));
vi.mock('../../features/scope-chat', () => ({
  ScopeChat: ({ onFinish }: { onFinish(input: unknown): Promise<unknown> }) => (
    <button
      onClick={() =>
        void onFinish({ sessionId: 's', scope: {}, attempt: 1, start: 'now', retainDraft() {} }).catch(() => {})
      }
    >
      Finish
    </button>
  ),
}));

it('carries Adjust choices to the allowlist before admitting the game', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/new?step=adjust']}>
        <Routes>
          <Route path="/new" element={<NewGameScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Want Set' }, { timeout: 10_000 }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  // Adjust's wants are not sound picks: with nothing liked on Sound, it still offers Skip.
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  await waitFor(() => expect(calls.save).toHaveBeenCalled());
  expect(calls.inventory.mock.calls[0]?.[0].set).toEqual({ set: 'want' });
  expect(calls.save.mock.calls[0]?.slice(0, 3)).toEqual([
    'game',
    expect.objectContaining({ set: { set: 'want' } }),
    [],
  ]);
  await waitFor(() => expect(calls.admit).toHaveBeenCalled());
  expect(calls.save.mock.invocationCallOrder[0]).toBeLessThan(calls.admit.mock.invocationCallOrder[0]!);
});

it('returns from a preview and from each drill-down without losing choices', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/new?step=adjust']}>
        <Routes>
          <Route path="/new" element={<NewGameScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Models' }, { timeout: 10_000 }));
  fireEvent.click(await screen.findByRole('button', { name: 'Want Set' }, { timeout: 10_000 }));
  fireEvent.click(screen.getByRole('button', { name: 'Set' }));
  fireEvent.click(screen.getByRole('button', { name: 'Pack' }));
  fireEvent.click(screen.getByRole('button', { name: 'Preview hero' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
  expect(screen.getByRole('button', { name: 'Models' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Preview hero' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { name: 'Want Set' })).toHaveAttribute('aria-pressed', 'true');
});

it('blocks navigation and duplicate finishes until the save is complete', async () => {
  let complete!: () => void;
  calls.save.mockClear().mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
  );
  calls.admit.mockClear();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/new?step=talk']}>
        <Routes>
          <Route path="/new" element={<NewGameScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  await waitFor(() => expect(calls.save).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  expect(calls.save).toHaveBeenCalledTimes(1);
  expect(calls.admit).not.toHaveBeenCalled();
  complete();
  await waitFor(() => expect(calls.admit).toHaveBeenCalledTimes(1));
});

it('does not admit a game when saving its asset choices fails', async () => {
  calls.save.mockClear().mockRejectedValueOnce(new Error('offline'));
  calls.admit.mockClear();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/new?step=talk']}>
        <Routes>
          <Route path="/new" element={<NewGameScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  await waitFor(() => expect(calls.save).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled());
  expect(calls.admit).not.toHaveBeenCalled();
});
