import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { normalizeAssetScope, resolveAssetScope, type AssetScope } from '@ogm/contracts/browser';

import {
  CatalogueChip,
  CatalogueIcon,
  CatalogueSearch,
  GlassMenuItem,
  GlassOrb,
  GlassPane,
} from '../../../components/glass';
import { getGame } from '../../../features/editor/api';
import { api } from '../../../lib/api/client';
import { useSession } from '../../../lib/api/session';
import { catalogueMediaUrl } from '../../catalogue/api';
import '../allowlist/allowlist.css';
import './asset-scope.css';

type Option = { id: string; label: string; packs: number; assets: number };
type PackOption = {
  id: string;
  title: string;
  artist: string | null;
  styles: string[];
  subpacks: { id: string; label: string; assets: number }[];
  assets: number;
  previews: Partial<Record<'thumb' | 'specimen' | 'diorama' | 'sheet', string>> | null;
};
type ScopeView = { scope: AssetScope; artists: Option[]; styles: Option[]; packs: PackOption[] };
type Key = keyof AssetScope['include'];
type State = 'in' | 'out' | undefined;

const stateOf = (scope: AssetScope, key: Key, id: string): State =>
  scope.include[key].includes(id) ? 'in' : scope.exclude[key].includes(id) ? 'out' : undefined;

/** Tap cycles a choice: not chosen, included, excluded. */
function cycle(scope: AssetScope, key: Key, id: string): AssetScope {
  const state = stateOf(scope, key, id);
  const drop = (ids: string[]) => ids.filter((item) => item !== id);
  return {
    version: 1,
    include: { ...scope.include, [key]: state === undefined ? [...scope.include[key], id] : drop(scope.include[key]) },
    exclude: { ...scope.exclude, [key]: state === 'in' ? [...scope.exclude[key], id] : drop(scope.exclude[key]) },
  };
}

const stateWords = { in: 'included', out: 'excluded' } as const;

function ScopeChip({
  label,
  count,
  unit = 'pack',
  state,
  onClick,
}: {
  label: string;
  count: number;
  unit?: 'pack' | 'asset';
  state: State;
  onClick(): void;
}) {
  return (
    <CatalogueChip
      selected={state === 'in'}
      className={state === 'out' ? 'is-excluded' : undefined}
      aria-label={`${label}, ${count} ${unit}${count === 1 ? '' : 's'}${state ? `, ${stateWords[state]}` : ''}`}
      onClick={onClick}
    >
      {state && <CatalogueIcon size={16} name={state === 'in' ? 'check' : 'close'} />}
      {label}
      <span className="scope-count">{count}</span>
    </CatalogueChip>
  );
}

export function AssetScopeScreen() {
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const userId = useSession().data?.user.id;
  const queryClient = useQueryClient();
  const path = `/games/${encodeURIComponent(gameId)}/assets/scope`;
  const back = `/g/${encodeURIComponent(gameId)}/assets`;
  const game = useQuery({ queryKey: ['allowlist-game', gameId, userId], queryFn: () => getGame(gameId) });
  const view = useQuery({ queryKey: ['asset-scope', gameId, userId], queryFn: () => api<ScopeView>(path) });
  const [draft, setDraft] = useState<AssetScope>();
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (view.data) setDraft(view.data.scope);
  }, [view.data]);
  const scope = draft ?? view.data?.scope;
  const packs = useMemo(() => view.data?.packs ?? [], [view.data]);
  const resolved = useMemo(
    () =>
      scope
        ? resolveAssetScope(
            scope,
            packs.map(({ id, artist, styles, subpacks }) => ({
              id,
              artist,
              styles,
              subpacks: subpacks.map((item) => item.id),
            })),
          )
        : undefined,
    [scope, packs],
  );
  const inScope = new Set(resolved?.packs ?? []);
  const dirty =
    !!scope &&
    !!view.data &&
    JSON.stringify(normalizeAssetScope(scope)) !== JSON.stringify(normalizeAssetScope(view.data.scope));
  const save = useMutation({
    mutationFn: () => api<{ scope: AssetScope }>(path, { method: 'PUT', json: { scope: normalizeAssetScope(scope!) } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['asset-scope', gameId] });
    },
  });
  const words = query.trim().toLowerCase();
  const shown = packs
    .filter((pack) => !words || `${pack.title} ${pack.id}`.toLowerCase().includes(words))
    .sort((a, b) => Number(inScope.has(b.id)) - Number(inScope.has(a.id)));
  const toggle = (key: Key, id: string) => scope && setDraft(cycle(scope, key, id));
  return (
    <section className="cat allowlist-screen scope-screen">
      <div className="glows" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="allowlist-head">
        <GlassOrb aria-label="Back" onClick={() => navigate(back)}>
          <CatalogueIcon size={20} name="back" />
        </GlassOrb>
        <h1>{game.data?.title ?? ''}</h1>
        <GlassOrb
          tone="go"
          aria-label="Save asset scope"
          disabled={!dirty || save.isPending}
          onClick={() => save.mutate()}
        >
          <CatalogueIcon size={20} name="check" />
        </GlassOrb>
      </header>
      {scope && view.data && (
        <div className="scope-body">
          <section aria-labelledby="scope-artists">
            <h2 id="scope-artists">Artists</h2>
            <div className="scope-chips">
              {view.data.artists.map((artist) => (
                <ScopeChip
                  key={artist.id}
                  label={artist.label}
                  count={artist.packs}
                  state={stateOf(scope, 'artists', artist.id)}
                  onClick={() => toggle('artists', artist.id)}
                />
              ))}
            </div>
          </section>
          <section aria-labelledby="scope-styles">
            <h2 id="scope-styles">Styles</h2>
            <div className="scope-chips">
              {view.data.styles.map((style) => (
                <ScopeChip
                  key={style.id}
                  label={style.label}
                  count={style.packs}
                  state={stateOf(scope, 'styles', style.id)}
                  onClick={() => toggle('styles', style.id)}
                />
              ))}
            </div>
          </section>
          <section aria-labelledby="scope-packs">
            <h2 id="scope-packs">
              Packs <span className="scope-count">{inScope.size}</span>
            </h2>
            <CatalogueSearch value={query} onChange={setQuery} searchLabel="Search packs" />
            <ul className="scope-packs">
              {shown.map((pack) => {
                const state = stateOf(scope, 'packs', pack.id);
                const image = catalogueMediaUrl(
                  pack.previews?.thumb ?? pack.previews?.specimen ?? pack.previews?.diorama ?? pack.previews?.sheet,
                );
                return (
                  <li key={pack.id}>
                    <GlassPane className={`scope-pack${inScope.has(pack.id) ? ' is-in' : ''}`}>
                      <GlassMenuItem
                        className="scope-pack-row"
                        aria-pressed={state === 'in'}
                        aria-label={`${pack.title}, ${pack.assets} assets${inScope.has(pack.id) ? ', in scope' : ''}${state ? `, ${stateWords[state]}` : ''}`}
                        onClick={() => toggle('packs', pack.id)}
                      >
                        {image ? <img src={image} alt="" loading="lazy" /> : <CatalogueIcon size={28} name="pack" />}
                        <span className="scope-pack-title">{pack.title}</span>
                        <span className="scope-count">{pack.assets}</span>
                        {state && <CatalogueIcon size={18} name={state === 'in' ? 'check' : 'close'} />}
                      </GlassMenuItem>
                      {pack.subpacks.length > 0 && (
                        <div className="scope-chips">
                          {pack.subpacks.map((subpack) => (
                            <ScopeChip
                              key={subpack.id}
                              label={subpack.label}
                              count={subpack.assets}
                              unit="asset"
                              state={stateOf(scope, 'subpacks', subpack.id)}
                              onClick={() => toggle('subpacks', subpack.id)}
                            />
                          ))}
                        </div>
                      )}
                    </GlassPane>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
      {(view.isError || game.isError || save.isError) && <p role="alert">Couldn’t load the asset scope. Try again.</p>}
    </section>
  );
}
