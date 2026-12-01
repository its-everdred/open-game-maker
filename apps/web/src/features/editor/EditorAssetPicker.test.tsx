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
  EditorPicker: ({ assets }: { assets: { title: string }[] }) => (
    <div>{assets.map((asset) => asset.title).join(', ')}</div>
  ),
}));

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
