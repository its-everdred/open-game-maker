import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { editorAssetCompatible } from '../../features/editor/editor-asset-compatibility';
import { ApiError, api } from '../../lib/api/client';
import { useSession } from '../../lib/api/session';
import { cataloguePacks, catalogueWaveform, type Asset } from '../../routes/catalogue/api';
import { useCatalog } from '../../routes/new/catalog';
import { GlassAssetBrowser, GlassButton, GlassToast } from '../glass';
import type {
  AssetBrowserCategory,
  AssetBrowserFacet,
  AssetBrowserGroup,
  AssetBrowserItem,
  AssetBrowserScope,
  AssetBrowserSort,
  AssetBrowserSurface,
} from '../glass/asset-browser/types';
import { asBrowserItem, browserAllowed, browserPage, type AllowlistResult, type BrowseParams } from './data';

type Props = {
  surface?: AssetBrowserSurface;
  game?: { id: string; name: string; image?: string };
  query?: string;
  use?: 'all' | 'in-game';
  kinds?: readonly string[];
  initialPath?: readonly string[];
  initialPacks?: readonly string[];
  assetTypes?: readonly string[];
  initialTag?: string;
  initialScope?: AssetBrowserScope;
  initialSelection?: readonly AssetBrowserItem[];
  editorKind?: BrowseParams['editorKind'];
  editorRig?: string;
  editorStyle?: string;
  onApproved?: () => void;
  onPathChange?: (path: readonly string[]) => void;
  onSelectionChange?: (items: readonly AssetBrowserItem[]) => void;
  onAttach?: (items: readonly AssetBrowserItem[]) => void;
  onOpenAsset?: (asset: Asset, camera?: Camera) => void;
  readOnly?: boolean;
  footer?: ReactNode;
};

const names: Record<string, string> = {
  visual: 'Visual',
  audio: 'Audio',
  animation: 'Animation',
  pixel: 'Pixel art',
  lowpoly: 'Low poly',
  flat2d: '2D',
  hd: 'HD',
  sfx: 'SFX',
  ui: 'UI',
  smallscaleint: 'SSI (SmallScaleInt)',
};
const icons: Record<string, string> = {
  visual: 'art',
  pixel: 'sprite',
  lowpoly: 'model',
  hd: 'model',
  flat2d: 'sprite',
};
const sources = {
  catalogue: 'Catalogue',
  newgame: 'New Game',
  picks: 'Editor picks',
  drawer: 'Chat',
  allowlist: 'Game assets',
};
const views = [
  ['iso', 'Isometric'],
  ['topdown', 'Top-down'],
  ['side', 'Side'],
] as const;
type View = (typeof views)[number][0];
const cameras = [
  ['iso', 'Isometric'],
  ['topdown', 'Top-down'],
  ['follow', 'Follow'],
] as const;
type Camera = (typeof cameras)[number][0];
const sorts = { pack: 'az', az: 'za', za: 'pack' } as const;
const titleOf = (id: string) => names[id] ?? id.replace(/-/g, ' ').replace(/^./, (initial) => initial.toUpperCase());
const emptyPath: readonly string[] = [];
const emptySelection: readonly AssetBrowserItem[] = [];

export function AssetBrowser({
  surface = 'catalogue',
  game,
  query = '',
  use = 'all',
  kinds,
  initialPath = emptyPath,
  initialPacks = emptyPath,
  assetTypes = emptyPath,
  initialTag,
  initialScope = 'allowed',
  initialSelection = emptySelection,
  editorKind,
  editorRig,
  editorStyle,
  onApproved,
  onPathChange,
  onSelectionChange,
  onAttach,
  onOpenAsset,
  readOnly,
  footer,
}: Props) {
  const user = useSession().data?.user.id;
  const [localPath, setPath] = useState(initialPath);
  const path = onPathChange ? initialPath : localPath;
  const [scope, setScope] = useState(initialScope);
  const [sort, setSort] = useState<AssetBrowserSort>('pack');
  const [view, setView] = useState<View>();
  const [camera, setCamera] = useState<Camera>();
  const [tag, setTag] = useState(initialTag);
  const [packs, setPacks] = useState(initialPacks);
  const [selected, setSelected] = useState(initialSelection);
  const selectedRef = useRef(selected);
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const allowlistPath = game && `/games/${encodeURIComponent(game.id)}/assets/allowlist`;
  const allowlist = useQuery({
    queryKey: ['allowlist', game?.id, user],
    queryFn: ({ signal }) => api<AllowlistResult>(allowlistPath!, { signal }),
    enabled: !!allowlistPath,
    staleTime: 30_000,
    retry: false,
  });
  const approved = allowlist.data && browserAllowed(allowlist.data);
  const browseInput: BrowseParams = {
    path,
    q: query.trim().slice(0, 200) || undefined,
    packs: packs.length ? packs : undefined,
    kinds,
    types: assetTypes.length ? assetTypes : undefined,
    tag,
    use: use === 'in-game' ? use : undefined,
    sort: sort === 'pack' ? undefined : sort,
    view: path[1] === 'pixel' ? view : undefined,
    allowed: scope === 'allowed' ? approved : undefined,
    editorKind,
    editorRig,
    editorStyle,
    results: editorKind || query.trim() || assetTypes.length || tag ? true : undefined,
  };
  const queryKey = ['asset-browser', user, game?.id, browseInput];
  const enabled = !game || !!approved || scope === 'all';
  const result = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => browserPage(browseInput, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled,
    staleTime: 30_000,
    retry: false,
  });
  const packList = useQuery({
    queryKey: ['catalogue-packs', user],
    queryFn: ({ signal }) => cataloguePacks(signal),
    enabled: path.length > 0,
    staleTime: 300_000,
    retry: false,
  });
  const availablePacks = useQuery({
    queryKey: ['asset-browser-packs', user, game?.id, { ...browseInput, packs: undefined }],
    queryFn: ({ signal }) => browserPage({ ...browseInput, packs: undefined, facetsOnly: true }, undefined, signal),
    enabled: enabled && packs.length > 0,
    staleTime: 30_000,
    retry: false,
  });
  const catalogue = useCatalog();
  const recovery = useRef('');
  const queryId = JSON.stringify(queryKey);
  useEffect(() => {
    if (
      result.isFetchNextPageError &&
      result.error instanceof ApiError &&
      result.error.status === 409 &&
      recovery.current !== queryId
    ) {
      recovery.current = queryId;
      void client.resetQueries({ queryKey: JSON.parse(queryId) as unknown[], exact: true });
    }
  }, [result.isFetchNextPageError, result.error, client, queryId]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function choose(items: readonly AssetBrowserItem[]) {
    selectedRef.current = items;
    setSelected(items);
    onSelectionChange?.(items);
  }
  function open(next: readonly string[]) {
    if (onPathChange) onPathChange(next);
    else setPath(next);
    setPacks([]);
    setTag(undefined);
    if (next[1] !== path[1]) {
      setView(undefined);
      setCamera(undefined);
    }
  }
  const rating = useMutation({
    mutationFn: ({ action, items }: { action: 'allow' | 'dislike'; items: readonly AssetBrowserItem[] }) => {
      const ids = items.map(({ id }) => id);
      return api(action === 'allow' ? allowlistPath! : `${allowlistPath}/dislikes`, {
        method: 'POST',
        json: action === 'allow' ? { ids } : { ids, source: sources[surface], note: 'Thumbs down' },
      });
    },
    onMutate: () => setNotice(''),
    onSuccess: async (_, { action, items }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['allowlist', game?.id] }),
        client.invalidateQueries({ queryKey: ['editor-picker-allowlist', game?.id] }),
      ]);
      const resolved = new Set(items.map(({ id }) => id));
      choose(selectedRef.current.filter(({ id }) => !resolved.has(id)));
      setNotice(action === 'allow' ? 'Allowed for this game' : 'Marked as disliked');
      if (action === 'allow') onApproved?.();
    },
  });

  const first = result.data?.pages[0];
  const packTitles = new Map(packList.data?.packs.map(({ id, title }) => [id, title]));
  const categories: AssetBrowserCategory[] = (first?.categories ?? []).map((category) => {
    const samples = category.samples.map((asset) => asBrowserItem(asset));
    const sample = samples[0];
    // Generated scene thumbnails live with the style showcase. Its routes still require the catalogue session.
    const set = catalogue.data?.flatMap(({ sets }) => sets).find(({ id }) => id === category.id);
    const firstStop = set?.showcase?.stops[0];
    const scene = firstStop?.region?.posterUrl ?? firstStop?.tileFallbackUrl;
    return {
      ...category,
      icon: icons[category.id] ?? sample?.kind,
      subtitle: category.packs === 1 ? '1 pack' : `${category.packs} packs`,
      thumb: scene?.startsWith('/api/catalog/style-sets/') ? { src: scene, mode: 'cover' } : undefined,
      images: samples.flatMap((item) => (item.image ? [{ src: item.image, mode: item.imageMode }] : [])),
      waveform: sample?.audio ? (sample.audio.waveform ?? []) : undefined,
      onClick: () => open([...path, category.id]),
    };
  });
  if (sort !== 'pack') categories.sort((a, b) => (sort === 'az' ? 1 : -1) * a.label.localeCompare(b.label));
  const labels = new Map(first?.trail.map(({ id, label }) => [id, label]));
  const breadcrumbs = [
    { id: 'assets', label: 'Assets', onClick: () => open([]) },
    ...path.map((id, index) => ({
      id,
      label: labels.get(id) ?? packTitles.get(id) ?? titleOf(id),
      onClick: () => open(path.slice(0, index + 1)),
    })),
  ];
  const assets = new Map(
    result.data?.pages.flatMap((page) =>
      page.assets
        .filter((asset) => !editorKind || editorAssetCompatible(asset, editorKind, editorRig))
        .map((asset) => [asset.id, asset] as const),
    ),
  );
  const dislikes = new Map(allowlist.data?.dislikes?.map((entry) => [entry.id, entry]));
  const tracks: AssetBrowserItem[] = [];
  const groups = new Map<string, AssetBrowserGroup & { items: AssetBrowserItem[] }>();
  for (const asset of assets.values()) {
    const item = asBrowserItem(asset, approved, dislikes);
    if (item.audio) tracks.push(item);
    else {
      const id = sort === 'pack' ? asset.pack.id : 'alphabetical';
      let group = groups.get(id);
      if (!group) groups.set(id, (group = { id, label: sort === 'pack' ? asset.pack.title : undefined, items: [] }));
      group.items.push(item);
    }
  }
  const packOptions = Object.keys(availablePacks.data?.packs ?? first?.packs ?? {}).sort((a, b) =>
    (packTitles.get(a) ?? a).localeCompare(packTitles.get(b) ?? b),
  );
  for (const id of packs) if (!packOptions.includes(id)) packOptions.push(id);
  const packFacet: AssetBrowserFacet | undefined =
    path.length && packOptions.length
      ? {
          label: 'Packs',
          options: [
            ...packOptions.map((id) => ({
              id,
              label: packTitles.get(id) ?? id,
              selected: packs.includes(id),
              onClick: () =>
                setPacks((current) =>
                  current.includes(id)
                    ? current.filter((pack) => pack !== id)
                    : current.length < 50
                      ? [...current, id]
                      : current,
                ),
            })),
            ...(packOptions.length > 1 && (first?.tags?.['use:tabletop'] || tag === 'use:tabletop')
              ? [
                  {
                    id: 'use:tabletop',
                    label: 'Tabletop assets',
                    selected: tag === 'use:tabletop',
                    onClick: () => setTag((current) => (current === 'use:tabletop' ? undefined : 'use:tabletop')),
                  },
                ]
              : []),
          ],
        }
      : undefined;
  const viewFacet: AssetBrowserFacet | undefined =
    path[0] === 'visual' && path[1] === 'pixel' && path.length === 2
      ? {
          label: 'View',
          icon: 'view',
          options: views.map(([id, label]) => ({
            id,
            label,
            selected: view === id,
            onClick: () => setView((value) => (value === id ? undefined : id)),
          })),
        }
      : path[1] === 'lowpoly'
        ? {
            label: 'Camera',
            icon: 'camera',
            options: cameras.map(([id, label]) => ({
              id,
              label,
              selected: camera === id,
              onClick: () => setCamera((value) => (value === id ? undefined : id)),
            })),
          }
        : undefined;
  const canRate = !!allowlistPath && allowlist.isSuccess && !readOnly && !rating.isPending;
  const status = (
    <>
      {((allowlist.isPending && !!game && scope === 'allowed') || (enabled && result.isPending)) && (
        <p role="status">Loading assets…</p>
      )}
      {allowlist.isError && (
        <p role="alert">
          Could not load game assets.{' '}
          <GlassButton size="sm" onClick={() => void allowlist.refetch()}>
            Retry
          </GlassButton>
        </p>
      )}
      {result.isError && !result.isFetchNextPageError && (
        <p role="alert">
          Could not load the catalogue.{' '}
          <GlassButton size="sm" onClick={() => void result.refetch()}>
            Retry
          </GlassButton>
        </p>
      )}
      {rating.isError && <p role="alert">Could not update the game assets. Try again.</p>}
      {result.isSuccess && !categories.length && !assets.size && <p>No assets found.</p>}
      {notice && <GlassToast>{notice}</GlassToast>}
    </>
  );
  return (
    <GlassAssetBrowser
      surface={surface}
      game={game}
      scope={scope}
      onScopeChange={setScope}
      breadcrumbs={breadcrumbs}
      categories={categories}
      groups={[...groups.values()]}
      tracks={tracks}
      packs={packFacet}
      facet={viewFacet}
      sort={path.length ? { value: sort, onCycle: () => setSort(sorts[sort]) } : undefined}
      selected={selected}
      onToggle={(item) => {
        if (selected.some(({ id }) => id === item.id)) choose(selected.filter(({ id }) => id !== item.id));
        else if (selected.length < 100) choose([...selected, item]);
      }}
      onClear={() => choose([])}
      onAllow={canRate ? (items) => rating.mutate({ action: 'allow', items }) : undefined}
      onDislike={canRate ? (items) => rating.mutate({ action: 'dislike', items }) : undefined}
      onAttach={
        onAttach &&
        ((items) => {
          onAttach(items);
          if (surface !== 'newgame') choose([]);
        })
      }
      onOpenAsset={
        onOpenAsset &&
        ((item) => {
          const asset = assets.get(item.id);
          if (asset) onOpenAsset(asset, path[1] === 'lowpoly' ? camera : undefined);
        })
      }
      loadWaveform={catalogueWaveform}
      status={status}
      footer={
        <>
          {(result.hasNextPage || result.isFetchNextPageError) && (
            <GlassButton
              size="sm"
              disabled={result.isFetchingNextPage}
              onClick={() => {
                if (result.error instanceof ApiError && result.error.status === 409)
                  void client.resetQueries({ queryKey, exact: true });
                else void result.fetchNextPage({ cancelRefetch: false });
              }}
            >
              {result.isFetchNextPageError ? 'Retry' : result.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </GlassButton>
          )}
          {footer}
        </>
      }
    />
  );
}
