import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AdjustSummary } from './AdjustSummary';
import { emptyAdjustSelection, toggleAdjustChoice } from './adjust-selection';

vi.mock('./adjust-inventory', () => ({
  loadAdjustInventory: async () => [
    { id: 'sprite', title: 'Hero', kind: 'sprite', packId: 'p', setIds: ['set'] },
    { id: 'sheet', title: 'Sheet', kind: 'sheet', packId: 'p', setIds: ['set'] },
    { id: 'map', title: 'Map', kind: 'map', packId: 'p', setIds: ['set'] },
  ],
}));
vi.mock('./adjust-catalog', () => ({ fetchAdjustUsage: async () => 2 }));

it('counts the wanted inventory by type and returns to editing', async () => {
  let selection = toggleAdjustChoice(emptyAdjustSelection(), 'set', 'set', 'want');
  selection = toggleAdjustChoice(selection, 'asset', 'map', 'avoid');
  const onReady = vi.fn();
  const onEdit = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdjustSummary
        styles={[
          {
            id: 'set',
            label: 'Set',
            familyId: 'iso',
            views: [],
            packs: [{ id: 'p', name: 'Pack', thumbnailUrl: null, aiGenerated: false }],
          },
        ]}
        selection={selection}
        allowAiGenerated
        onEdit={onEdit}
        onReady={onReady}
      />
    </QueryClientProvider>,
  );
  expect(await screen.findByLabelText('Sprites: 2')).toBeInTheDocument();
  expect(await screen.findByLabelText('Used in 2 games')).toBeInTheDocument();
  expect(screen.getByLabelText('Maps: 0')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Set/ }));
  expect(onEdit).toHaveBeenCalled();
  await waitFor(() => expect(onReady).toHaveBeenLastCalledWith(true));
});
