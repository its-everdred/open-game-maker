import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ControlContext } from './Inspector';
import { EditorAssetPicker } from './EditorAssetPicker';

vi.mock('../../lib/api/client', () => ({
  api: vi.fn(async () => ({
    assets: [
      {
        id: 'a',
        asset: {
          id: 'a',
          title: 'Music',
          kind: 'music',
          pack: { title: 'Pack' },
          license: 'CC0',
          previews: { source: '/api/catalog/media/music' },
        },
      },
      {
        id: 'b',
        asset: {
          id: 'b',
          title: 'Effect',
          kind: 'sfx',
          pack: { title: 'Pack' },
          license: 'CC0',
          previews: { source: '/api/catalog/media/effect' },
        },
      },
    ],
  })),
}));
vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: { user: { id: 'creator' } } }) }));
vi.mock('../../components/glass', () => ({
  EditorPicker: ({ assets, addDisabled }: { assets: { title: string }[]; addDisabled?: boolean }) => (
    <div>
      {assets.map((asset) => asset.title).join(', ')}
      <button disabled={addDisabled}>Add</button>
    </div>
  ),
}));

it('forwards the editor save state to the shared picker', async () => {
  const context = {
    control: {
      id: 'scene.music',
      label: 'Music',
      scope: 'global',
      path: '/music',
      widget: { kind: 'asset', assetKind: 'music' },
      default: { id: 't3:game/music' },
    },
    targets: 'global',
    value: { id: 't3:game/music' },
    scopeLabel: 'Game',
  } as ControlContext;
  const pending = { addDisabled: true };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EditorAssetPicker
        gameId="game"
        context={context}
        onAdd={vi.fn()}
        onUndo={vi.fn()}
        onSwap={vi.fn()}
        {...pending}
      />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('button', { name: 'Add' })).toBeDisabled();
});

it('offers only allowlisted assets of the slot kind', async () => {
  const context: ControlContext = {
    control: {
      id: 'scene.music',
      label: 'Music',
      scope: 'global',
      path: '/music',
      widget: { kind: 'asset', assetKind: 'music' },
      default: { id: 't3:game/music' },
    },
    targets: 'global',
    value: { id: 't3:game/music' },
    scopeLabel: 'Game',
  };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EditorAssetPicker gameId="game" context={context} onAdd={vi.fn()} onUndo={vi.fn()} onSwap={vi.fn()} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText('Music')).toBeInTheDocument();
  expect(screen.queryByText('Effect')).toBeNull();
});

it('offers the clips of a rigged model on the slot rig, not models on other rigs', async () => {
  const { api } = await import('../../lib/api/client');
  const model = (id: string, rigId: string, clip: string) => ({
    id,
    asset: {
      id,
      title: id,
      kind: 'model',
      rigId,
      clips: [{ name: clip, duration_s: 1 }],
      pack: { title: 'Pack' },
      license: 'CC0',
      previews: { source: `/api/catalog/media/${id}` },
    },
  });
  vi.mocked(api).mockResolvedValueOnce({
    assets: [model('hero', 'rig:hero', 'attack-melee-right'), model('other', 'rig:other', 'other-swing')],
  });
  const context: ControlContext = {
    control: {
      id: 'hero.attack',
      label: 'Attack',
      scope: 'global',
      path: '/globals/hero.attack',
      widget: { kind: 'asset', assetKind: 'animation', rigId: 'rig:hero' },
      default: { id: 'hero', clip: 'attack-melee-right' },
    },
    targets: 'global',
    value: { id: 'hero', clip: 'attack-melee-right' },
    scopeLabel: 'Game',
  };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EditorAssetPicker gameId="game" context={context} onAdd={vi.fn()} onUndo={vi.fn()} onSwap={vi.fn()} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText('attack-melee-right')).toBeInTheDocument();
  expect(screen.queryByText(/other-swing/)).toBeNull();
});
