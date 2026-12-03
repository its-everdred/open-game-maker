import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../lib/api/client';
import { AssetTile, CatalogueChip, CatalogueIcon, CatalogueSearch, LicenceBadge } from '../../components/glass';
import { AudioPacks } from './AudioPacks';
import { cataloguePage, cataloguePacks, previewUrl, type Asset, type Filters } from './api';
import { assetLicence } from './licence';
import './catalogue-screen.css';

export { assetLicence } from './licence';

const kinds = [
  ['sprite', 'Sprites'],
  ['model', 'Models'],
  ['animation', 'Animations'],
  ['map', 'Maps'],
  ['effect', 'Effects'],
  ['music', 'Music'],
  ['sfx', 'SFX'],
  ['voice', 'Voices'],
  ['ui-kit', 'UI'],
] as const;
const empty: Filters = { q: '', kind: '', style: '', pack: '', license: '', rights: '' };
const rightsOptions = [
  ['cc0', 'CC0'],
  ['credit', 'Credit'],
  ['in-game', 'In-game'],
  ['no-ai', 'NoAI'],
] as const;

export function CatalogueScreen() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rigId = searchParams.get('rig');
  const queryClient = useQueryClient();
  const linkedKind = searchParams.get('kind') ?? '';
  const audio = linkedKind === 'sfx' || linkedKind === 'music';
  // In audio views `pack` names the expanded pack; elsewhere it filters.
  const [filters, setFilters] = useState<Filters>(() => ({
    ...empty,
    q: searchParams.get('q') ?? '',
    kind: kinds.some(([kind]) => kind === linkedKind) ? linkedKind : '',
    pack: audio ? '' : (searchParams.get('pack') ?? ''),
  }));
  const linkParams = (next: Record<string, string | null>) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        for (const [key, value] of Object.entries(next)) {
          if (value) params.set(key, value);
          else params.delete(key);
        }
        return params;
      },
      { replace: true },
    );
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const cursorRecovery = useRef(false);
  useEffect(() => {
    if (filters.q === search) return;
    const timer = window.setTimeout(() => {
      setSelectedId(null);
      setFilters((current) => (current.q === search ? current : { ...current, q: search }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, filters.q]);
  const sentinel = useRef<HTMLDivElement>(null);
  const kindRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A deep-linked kind may sit off-screen in the scrolling chip row.
    kindRow.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, []);
  const facets = useQuery({
    queryKey: ['catalogue-facets'],
    queryFn: ({ signal }) => cataloguePage(empty, null, signal),
    staleTime: 60_000,
    retry: false,
  });
  const packs = useQuery({ queryKey: ['catalogue-packs'], queryFn: ({ signal }) => cataloguePacks(signal) });
  const packNames = new Map((packs.data?.packs ?? []).map((pack) => [pack.id, pack.title]));
  const result = useInfiniteQuery({
    queryKey: ['catalogue', filters],
    queryFn: ({ pageParam, signal }) =>
      !pageParam && Object.values(filters).every((value) => !value)
        ? queryClient.fetchQuery({
            queryKey: ['catalogue-facets'],
            queryFn: ({ signal: sharedSignal }) => cataloguePage(empty, null, sharedSignal),
            staleTime: 60_000,
          })
        : cataloguePage(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  useEffect(() => {
    cursorRecovery.current = false;
  }, [filters]);
  const resetCatalogue = async () => {
    await queryClient.invalidateQueries({ queryKey: ['catalogue-facets'], exact: true });
    await queryClient.resetQueries({ queryKey: ['catalogue', filters], exact: true });
  };
  useEffect(() => {
    if (
      result.isFetchNextPageError &&
      result.error instanceof ApiError &&
      result.error.status === 409 &&
      !cursorRecovery.current
    ) {
      cursorRecovery.current = true;
      void (async () => {
        await queryClient.invalidateQueries({ queryKey: ['catalogue-facets'], exact: true, refetchType: 'none' });
        await queryClient.resetQueries({ queryKey: ['catalogue', filters], exact: true });
      })();
    }
  }, [result.isFetchNextPageError, result.error, queryClient, filters]);
  const fetchNextPage = result.fetchNextPage;
  const canFetch = result.hasNextPage && !result.isFetching && !result.isFetchNextPageError;
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !canFetch || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage({ cancelRefetch: false });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [canFetch, fetchNextPage]);
  const update = (key: keyof Filters, value: string) => {
    setSelectedId(null);
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const assets = useMemo(() => result.data?.pages.flatMap((page) => page.assets) ?? [], [result.data]);
  useEffect(() => {
    if (result.isSuccess && !result.isFetching && selectedId && !assets.some((asset) => asset.id === selectedId))
      setSelectedId(null);
  }, [assets, result.isSuccess, result.isFetching, selectedId]);
  const groups: Asset[][] = [];
  for (const asset of assets) {
    const last = groups[groups.length - 1];
    if (last && last[0]?.pack.id === asset.pack.id) last.push(asset);
    else groups.push([asset]);
  }
  const audioView = filters.kind === 'sfx' || filters.kind === 'music';
  const expandedPack = audioView ? searchParams.get('pack') : null;
  const audioPacks = Object.entries(result.data?.pages[0]?.facets.pack ?? {})
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, title: packNames.get(id) ?? id, count }))
    .sort((a, b) => a.title.localeCompare(b.title));
  const preview = audioView ? undefined : (assets.find((asset) => asset.id === selectedId) ?? assets[0]);
  return (
    <section className="catalogue-screen">
      <header className="catalogue-header">
        <Link to="/all" aria-label="Back" className="catalogue-back">
          <CatalogueIcon name="back" size={20} />
        </Link>
        <h1>Catalogue</h1>
        <CatalogueSearch value={search} onChange={setSearch} />
      </header>
      <div className="catalogue-layout">
        <aside className="catalogue-filters">
          <div className="catalogue-kinds" aria-label="Type" ref={kindRow}>
            {kinds.map(([kind, title]) => (
              <CatalogueChip
                key={kind}
                selected={filters.kind === kind}
                onClick={() => {
                  const next = filters.kind === kind ? '' : kind;
                  update('kind', next);
                  linkParams({ kind: next || null, pack: null });
                }}
              >
                <CatalogueIcon name={kind} />
                {title}
              </CatalogueChip>
            ))}
          </div>
          <div className="catalogue-facets">
            {(['style', 'pack', 'rights'] as const).map((key) => {
              const label = key === 'rights' ? 'Licence' : key[0]!.toUpperCase() + key.slice(1);
              const values =
                key === 'rights'
                  ? rightsOptions.map(([value]) => value)
                  : Object.keys(facets.data?.facets[key] ?? {}).sort();
              const valueLabel = (value: string) =>
                key === 'rights'
                  ? (rightsOptions.find(([id]) => id === value)?.[1] ?? value)
                  : key === 'pack'
                    ? (packNames.get(value) ?? value)
                    : value;
              return (
                <div className="catalogue-facet" key={key}>
                  <label className="catalogue-select">
                    <span>{label}</span>
                    <select
                      aria-label={label}
                      value={filters[key]}
                      onChange={(event) => update(key, event.target.value)}
                    >
                      <option value="">{label}</option>
                      {values.map((value) => (
                        <option value={value} key={value}>
                          {valueLabel(value)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="catalogue-facet-list">
                    <span>{label}</span>
                    <div>
                      {values.map((value) => (
                        <CatalogueChip
                          key={value}
                          selected={filters[key] === value}
                          onClick={() => update(key, filters[key] === value ? '' : value)}
                        >
                          {valueLabel(value)}
                        </CatalogueChip>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
        <div className="catalogue-results" aria-busy={result.isFetching}>
          {result.isPending && <p role="status">Loading assets…</p>}
          {result.isError && !result.isFetchNextPageError && (
            <div role="alert">
              <p>Could not load the catalogue.</p>
              <button type="button" onClick={() => void resetCatalogue()}>
                Retry
              </button>
            </div>
          )}
          {!result.isPending && !result.isError && (audioView ? audioPacks : assets).length === 0 && (
            <p>No assets found.</p>
          )}
          {audioView && (
            <AudioPacks
              filters={filters}
              packs={audioPacks}
              expanded={expandedPack}
              onToggle={(id) => linkParams({ pack: expandedPack === id ? null : id })}
              detailSearch={rigId ? `?rig=${encodeURIComponent(rigId)}` : ''}
            />
          )}
          <div className="catalogue-grid" hidden={audioView}>
            {groups.map((group) => (
              <div className="catalogue-pack-group" role="group" aria-label={group[0]!.pack.title} key={group[0]!.id}>
                {group.map((asset) => (
                  <AssetTile
                    key={asset.id}
                    title={asset.title}
                    pack={asset.pack.title}
                    image={previewUrl(asset)}
                    kind={asset.kind}
                    licence={assetLicence(asset)}
                    usedInCount={new Set(asset.usedIn.map((entry) => entry.game)).size}
                    selected={selectedId === asset.id}
                    onClick={() =>
                      navigate(
                        `/all/catalogue/asset/${encodeURIComponent(asset.id)}${rigId ? `?rig=${encodeURIComponent(rigId)}` : ''}`,
                      )
                    }
                  />
                ))}
              </div>
            ))}
          </div>
          {!audioView && result.isFetchNextPageError && (
            <button
              type="button"
              onClick={() => {
                if (result.error instanceof ApiError && result.error.status === 409) void resetCatalogue();
                else void fetchNextPage({ cancelRefetch: false });
              }}
            >
              Retry
            </button>
          )}
          {!audioView && <div ref={sentinel} />}
        </div>
        {preview && (
          <aside className="catalogue-preview">
            <span className="catalogue-preview-stage">
              {previewUrl(preview) ? (
                <img src={previewUrl(preview)} alt="" />
              ) : (
                <CatalogueIcon name={preview.kind ?? 'sprite'} size={80} />
              )}
              <LicenceBadge kind={assetLicence(preview)} />
            </span>
            <h2>{preview.title}</h2>
            <p>{preview.pack.title}</p>
          </aside>
        )}
      </div>
    </section>
  );
}
