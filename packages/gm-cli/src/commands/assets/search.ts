import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ResolvedCard } from '@ogm/asset-cards';
import {
  CATALOG_KINDS,
  CATALOG_RIGHTS,
  familyFor,
  formatRow,
  packOf,
  searchCatalogue,
  setFor,
  type CatalogKind,
  type CatalogRightsFilter,
} from '@ogm/asset-cards/catalogue-search';

import { CARD_KIND_ALIASES, CATALOG_FILTER_FLAGS, FILTER_FLAGS, catalogTag, toQuery } from '../../assets-query.js';
import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { printJson, requireAssetsRoot } from '../../context.js';

/** Packs listed in catalog.json; zero (or no file) keeps the card search, as before. */
function catalogPackCount(root: string): number {
  const file = join(root, 'catalog.json');
  if (!existsSync(file)) return 0;
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as { packs?: unknown };
  return Array.isArray(parsed.packs) ? parsed.packs.length : 0;
}

/** The game's style family and compatibility sets inferred from `./assets.lock.json`. */
function lockContext(cwd: string): { family: string; sets: string[]; packs: string[] } | undefined {
  const file = join(cwd, 'assets.lock.json');
  if (!existsSync(file)) return undefined;
  let lock: { family?: unknown; assets?: unknown };
  try {
    lock = JSON.parse(readFileSync(file, 'utf8')) as { family?: unknown; assets?: unknown };
  } catch {
    throw new UsageError('assets.lock.json is not valid JSON', 'git diff assets.lock.json');
  }
  if (typeof lock.family !== 'string' || !lock.family) {
    throw new UsageError(
      'assets.lock.json has no style family',
      'set "family" in assets.lock.json (gm help assets search)',
    );
  }
  const sets = new Set<string>();
  const packs = new Set<string>();
  if (Array.isArray(lock.assets)) {
    for (const asset of lock.assets) {
      const id =
        typeof asset === 'object' && asset !== null && typeof (asset as { id?: unknown }).id === 'string'
          ? (asset as { id: string }).id
          : undefined;
      const pack = id ? packOf(id) : undefined;
      if (pack) packs.add(pack);
      const set = pack && familyFor(pack) === lock.family ? setFor(pack) : undefined;
      if (set) sets.add(set.id);
    }
  }
  return { family: lock.family, sets: [...sets], packs: [...packs] };
}

export const command: GmCommand = {
  name: 'assets search',
  summary: 'find assets and collections by words and filters (in-game rights by default)',
  usage: '<words...> [filters]',
  example: 'assets search dungeon wall --kind model/kit',
  flags: {
    ...FILTER_FLAGS,
    ...CATALOG_FILTER_FLAGS,
    rights: { type: 'string', help: 'catalogue rights category (cc0, credit, in-game, no-ai)' },
    use: { ...FILTER_FLAGS.use!, help: 'allowed use, or all for ordinary catalogue searches' },
    'any-family': { type: 'boolean', default: false, help: "search outside this game's style family (needs --reason)" },
    reason: { type: 'string', help: "why the search leaves this game's family (logged)" },
    allowed: { type: 'boolean', default: false, help: "only assets on this game's allowlist" },
  },
  async run(ctx, args, flags) {
    const assetsRoot = requireAssetsRoot(ctx);
    // Imported only for --allowed: the allowlist helpers load the contracts' schemas (#1896).
    const selection = flags.allowed === true ? await import('../../assets-allowlist.js') : undefined;
    const file = selection?.allowlistPath(ctx.cwd);
    const snapshot = file ? selection?.readSelection(file) : undefined;
    const list = snapshot?.list;
    const rules = snapshot?.rules;
    const allowed = list ? new Set(list.assets.map((entry) => entry.id)) : undefined;
    const allowedPacks = new Set(rules?.packs.map((entry) => entry.id) ?? []);
    const excluded = new Set(rules?.excluded ?? []);
    const allUses = flags.use === 'all';
    const q = toQuery('assets search', args, allUses ? { ...flags, use: 'in-game' } : flags);
    // R55: inside a game repo, search stays in the lockfile's family (plus `any`) unless an exception is logged.
    const anyFamily = flags['any-family'] === true;
    const reason = typeof flags.reason === 'string' ? flags.reason.trim() : '';
    if (anyFamily && !reason) {
      throw new UsageError('--any-family needs --reason', 'gm assets search <words> --any-family --reason "<why>"');
    }
    const lock = lockContext(ctx.cwd);
    const gameFamily = lock?.family;
    // `--family` picks another family for a lineup; leaving the game's family still needs a logged reason.
    const leaves = gameFamily !== undefined && (anyFamily || (q.family !== undefined && q.family !== gameFamily));
    if (leaves && !reason) {
      throw new UsageError(
        `--family ${q.family} is outside this game's family (${gameFamily})`,
        `gm assets search <words> --family ${q.family} --reason "<why>"`,
      );
    }
    if (lock && gameFamily && !anyFamily && !q.family) {
      q.gameFamily = gameFamily;
      if (lock.sets.length > 0) {
        q.gameSets = lock.sets;
        q.gamePacks = lock.packs;
      }
    }
    // Explicit allowlist selections are creator-authorized, including choices outside the initial lock.
    // The allowlist filter still restricts every returned asset to an admitted id or pack.
    if (allowed) {
      q.gameFamily = undefined;
      q.gameSets = undefined;
      q.gamePacks = undefined;
    }
    if (leaves) ctx.emit('assets.family_exception', { family: gameFamily, reason, query: args.join(' ') });
    // The catalogue and CLI share one index and ordering; a game lock is a filter on those results.
    // Only the specialist card filters keep the card search below.
    const catalogQuery =
      !q.family &&
      !q.set &&
      !q.pov &&
      !q.rigId &&
      !q.sameRigAs &&
      !q.includeDraft &&
      !q.generated &&
      !q.tier &&
      !q.directions &&
      !q.collection &&
      !q.subkind &&
      !q.moods?.length &&
      !q.genres?.length &&
      (!q.kind || CATALOG_KINDS.includes(q.kind as CatalogKind));
    if (flags.rights !== undefined && !CATALOG_RIGHTS.includes(flags.rights as CatalogRightsFilter))
      throw new UsageError('unknown rights category', 'gm assets search --rights cc0');
    const catalogueFilters = {
      ...(typeof flags.pack === 'string' ? { pack: flags.pack } : {}),
      ...(typeof flags.style === 'string' ? { style: flags.style } : {}),
      ...(typeof flags.license === 'string' ? { license: flags.license } : {}),
      ...catalogTag(flags, 'assets search'),
      ...(typeof flags.rights === 'string' ? { rightsFilter: flags.rights as CatalogRightsFilter } : {}),
      ...(flags['ai-generated'] === true ? { aiGenerated: true } : q.excludeAiGenerated ? { aiGenerated: false } : {}),
    };
    if (catalogQuery && catalogPackCount(assetsRoot)) {
      const query = {
        words: args.join(' '),
        kind: q.kind as CatalogKind | undefined,
        use: allUses ? undefined : q.use,
        ...catalogueFilters,
        gameFamily: q.gameFamily,
        gameSets: q.gameSets,
        gamePacks: q.gamePacks,
        allowedIds: allowed ? [...allowed].sort() : undefined,
        allowedPacks: allowed ? [...allowedPacks].sort() : undefined,
        excludedIds: allowed ? [...excluded].sort() : undefined,
      };
      // A persisted snapshot: rebuilding the full projection per call took a minute on the real library (#1771).
      const hits = await searchCatalogue(assetsRoot, query, ctx.limit);
      for (const { asset: hit, card } of hits) {
        if (ctx.json) printJson(ctx, card ?? hit);
        else
          ctx.out(
            card ? formatRow(card) : `${hit.id}  ${hit.kind}  ${hit.title}${hit.aiGenerated ? '  [AI-generated]' : ''}`,
          );
      }
      if (!hits.length && !ctx.json) ctx.err('no hits. Try: fewer words, --include-draft, or gm assets facets');
      ctx.emit('assets.search', { args, flags: { ...flags, help: undefined }, hits: hits.length });
      return EXIT.ok;
    }
    // The card loaders are imported only here, so a catalogue search skips their start-up cost (#1896).
    const { ATLAS_PACK, cardById, isAtlasSpriteId, loadIndex, search, searchAtlas } = await import('@ogm/asset-cards');
    const index = await loadIndex(assetsRoot);
    if (q.sameRigAs && !index.cards.some((card) => card.id === q.sameRigAs)) {
      throw new UsageError(`unknown card id "${q.sameRigAs}"`, 'gm assets search <words> to find an id');
    }
    if (flags.rights)
      throw new UsageError('--rights requires an ordinary catalogue search', 'gm assets search --rights cc0');
    if (allUses)
      throw new UsageError(
        '--use all requires an ordinary catalogue search (no specialist card filters)',
        'gm assets search <words> --use all',
      );
    // Specialist card filters use the card vocabulary; translate catalogue aliases for those searches.
    const alias = q.kind && CARD_KIND_ALIASES[q.kind];
    if (alias) {
      q.kind = alias.kind;
      q.subkind = [alias.subkind, q.subkind].filter(Boolean).join('/') || undefined;
    }
    const allowedAtlas =
      allowed && !allowedPacks.has(ATLAS_PACK)
        ? [...allowed]
            .filter(isAtlasSpriteId)
            .map((id) => cardById(assetsRoot, index, id))
            .filter((card): card is ResolvedCard => card !== undefined && packOf(card.id) === ATLAS_PACK)
        : undefined;
    const atlas = allowedAtlas
      ? search({ ...index, cards: allowedAtlas.filter((card) => !excluded.has(card.id)) }, { ...q, limit: ctx.limit })
      : searchAtlas(assetsRoot, index, { ...q, limit: ctx.limit }, allowed ? [...excluded] : undefined);
    const atlasSubjectPrefix = `t1:${ATLAS_PACK}/subjects/`;
    const indexed = search(
      {
        ...index,
        cards: index.cards.filter(
          (card) =>
            !card.id.startsWith(atlasSubjectPrefix) &&
            !excluded.has(card.id) &&
            (!allowed || allowed.has(card.id) || allowedPacks.has(packOf(card.id) ?? '')),
        ),
      },
      { ...q, limit: ctx.limit },
    );
    const hits: typeof indexed = [];
    const seen = new Set<string>();
    for (let at = 0; hits.length < ctx.limit && (at < indexed.length || at < atlas.length); at += 1) {
      for (const card of [indexed[at], atlas[at]]) {
        if (card && !seen.has(card.id) && hits.length < ctx.limit) {
          seen.add(card.id);
          hits.push(card);
        }
      }
    }
    for (const card of hits) {
      if (ctx.json) printJson(ctx, card);
      else {
        const subject = packOf(card.id) === ATLAS_PACK ? card.describe?.objects?.[0]?.replaceAll('-', ' ') : undefined;
        ctx.out(`${formatRow(card)}${subject ? `  [subject: ${subject}]` : ''}`);
      }
    }
    if (hits.length === 0 && !ctx.json) ctx.err('no hits. Try: fewer words, --include-draft, or gm assets facets');
    ctx.emit('assets.search', { args, flags: { ...flags, help: undefined }, hits: hits.length });
    return EXIT.ok;
  },
};
