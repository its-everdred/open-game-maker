import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { AdjustStep } from './AdjustStep';
import { emptyAdjustSelection } from './adjust-selection';

vi.mock('./AdjustAssetGrid', () => ({
  AdjustAssetGrid: ({ onChoice }: { onChoice(id: string, choice: 'want'): void }) => (
    <button onClick={() => onChoice('hero', 'want')}>Choose hero</button>
  ),
}));
const matchPacks = vi.hoisted(() => vi.fn().mockResolvedValue(['pack', 'other-pack']));
vi.mock('./adjust-catalog', () => ({ fetchAdjustUsage: async () => 2, fetchAdjustMatches: matchPacks }));
vi.mock('../catalogue/api', () => ({
  cataloguePacks: async () => ({
    packs: [
      {
        id: 'pack',
        title: 'Pack',
        vendor: 'Test artist',
        counts: { sprite: 2, model: 1 },
        license: 'CC0',
        rights: { uses: ['in-game', 'vision-input'], attribution: null },
      },
    ],
  }),
}));

it('preserves set, pack and asset choices while drilling down and back', async () => {
  function Harness() {
    const [selection, setSelection] = useState(emptyAdjustSelection);
    const [location, setLocation] = useState<{ setId?: string; packId?: string }>({});
    return (
      <>
        <button onClick={() => setLocation(location.packId ? { setId: location.setId } : {})}>Back</button>
        <AdjustStep
          styles={[
            {
              id: 'iso-set',
              label: 'Isometric',
              familyId: 'iso',
              views: [],
              packs: [{ id: 'pack', name: 'Pack', thumbnailUrl: null, aiGenerated: false }],
            },
            {
              id: 'other',
              label: 'Other',
              familyId: 'other',
              views: [],
              packs: [{ id: 'other-pack', name: 'Other pack', thumbnailUrl: null, aiGenerated: false }],
            },
          ]}
          selectedStyleId="iso-set"
          allowAiGenerated
          selection={selection}
          onChange={setSelection}
          onPreview={() => {}}
          location={location}
          onLocationChange={setLocation}
        />
      </>
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Harness />
    </QueryClientProvider>,
  );
  expect(await screen.findByLabelText('Used in 2 games')).toBeInTheDocument();
  expect(await screen.findByLabelText('CC0, free to use')).toBeInTheDocument();
  expect(screen.getByLabelText('1 pack')).toBeVisible();
  expect(screen.getByText('Test artist')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Open Other' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Want Isometric' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open Isometric' }));
  expect(screen.getByLabelText('3 assets')).toBeVisible();
  expect(screen.getByText('3 assets')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Want Isometric' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: "Don't want Isometric" }));
  expect(screen.getByRole('button', { name: "Don't want Isometric" })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Want Isometric' }));
  fireEvent.click(screen.getByRole('button', { name: "Don't want Pack" }));
  fireEvent.click(screen.getByRole('button', { name: 'Open Pack' }));
  fireEvent.click(screen.getByRole('button', { name: 'Choose hero' }));
  expect(screen.getByRole('status')).toHaveAttribute('aria-label', '2 wanted, 1 not wanted');
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { name: "Don't want Pack" })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { name: 'Want Isometric' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Look: Isometric' }));
  expect(screen.getByRole('button', { name: 'Open Other' })).toBeVisible();
});

it('filters by the earlier world and vibe and lets the player broaden the results', async () => {
  matchPacks.mockClear();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdjustStep
        styles={[
          {
            id: 'set',
            label: 'Set',
            familyId: 'iso',
            views: [],
            packs: [{ id: 'pack', name: 'Pack', thumbnailUrl: null, aiGenerated: false }],
          },
        ]}
        worlds={['Forest']}
        vibes={['Cozy']}
        allowAiGenerated
        selection={emptyAdjustSelection()}
        onChange={() => {}}
        onPreview={() => {}}
        location={{}}
        onLocationChange={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByRole('button', { name: 'Open Set' });
  expect(matchPacks).toHaveBeenCalledWith('sprite', ['Forest'], ['Cozy'], true, expect.anything());
  fireEvent.click(screen.getByRole('button', { name: 'World: Forest' }));
  await waitFor(() => expect(matchPacks).toHaveBeenCalledWith('sprite', [], ['Cozy'], true, expect.anything()));
});

it('allows selecting an atlas group without expanding its sprites', async () => {
  const atlas = 'angais-pixel-art-atlas';
  matchPacks.mockResolvedValueOnce([atlas]);
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdjustStep
        styles={[
          {
            id: 'atlas-set',
            label: 'Atlas',
            familyId: 'f',
            views: [],
            packs: [{ id: atlas, name: 'Atlas', thumbnailUrl: null, aiGenerated: true }],
          },
        ]}
        allowAiGenerated
        selection={emptyAdjustSelection()}
        onChange={onChange}
        onPreview={() => {}}
        location={{}}
        onLocationChange={() => {}}
      />
    </QueryClientProvider>,
  );
  const want = await screen.findByRole('button', { name: 'Want Atlas' });
  expect(want).toBeEnabled();
  fireEvent.click(want);
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ set: expect.objectContaining({ 'atlas-set': 'want' }) }),
  );
});

// Kevin (2026-11-28, #1549): a Tabletop game starts Adjust on tabletop packs from every style; the creator can broaden.
it('starts the Tabletop assets filter on when the genre suggests it and keeps tagged packs from every style', async () => {
  const tagged = (id: string, name: string) => ({
    id,
    name,
    thumbnailUrl: null,
    aiGenerated: false,
    tags: ['use:tabletop'],
  });
  matchPacks.mockResolvedValue(['dice', 'cards', 'dungeon']);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdjustStep
        styles={[
          { id: 'low-poly', label: 'Low poly', familyId: 'low-poly', views: [], packs: [tagged('dice', 'Dice')] },
          {
            id: 'cartoon',
            label: 'Cartoon',
            familyId: 'cartoon',
            views: [],
            packs: [
              tagged('cards', 'Cards'),
              { id: 'dungeon', name: 'Dungeon', thumbnailUrl: null, aiGenerated: false },
            ],
          },
          {
            id: 'pixel',
            label: 'Pixel',
            familyId: 'pixel',
            views: [],
            packs: [{ id: 'dungeon', name: 'Dungeon', thumbnailUrl: null, aiGenerated: false }],
          },
        ]}
        allowAiGenerated
        selection={emptyAdjustSelection()}
        onChange={() => {}}
        onPreview={() => {}}
        location={{}}
        onLocationChange={() => {}}
        suggestedTags={['use:tabletop']}
      />
    </QueryClientProvider>,
  );
  const chip = await screen.findByRole('button', { name: 'Tabletop assets' });
  expect(chip).toHaveAttribute('aria-pressed', 'true');
  expect(await screen.findByRole('button', { name: 'Open Low poly' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Open Cartoon' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Open Pixel' })).toBeNull();
  fireEvent.click(chip);
  expect(screen.getByRole('button', { name: 'Open Pixel' })).toBeVisible();
  matchPacks.mockResolvedValue(['pack', 'other-pack']);
});
