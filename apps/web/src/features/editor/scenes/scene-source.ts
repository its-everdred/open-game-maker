import { getEditorScenes } from '../api';

/**
 * Where the editor's scene strip gets its scenes: the game's scene documents (#1207: `scenes/<scene>.scene.json` heads
 * and their revision logs). A review link (`?mode=edit&scenes=fixture`) shows Dusk Helm's scenarios as sample scenes.
 */

/** One card in the strip, read from a scene head and its last revision. */
export type SceneCard = {
  /** The scene document id (`SceneDoc.scene`). */
  id: string;
  title: string;
  /** The head revision (`SceneHead.rev`); 0 for a scene nobody has saved yet. */
  rev: number;
  /** Who wrote the head revision (`SceneRevision.author`): a creator slug such as `kevin`, or `agent:<ticket>`. */
  author: string;
  /** The ticket whose agent started the scene (`SceneRevision.author` of rev 1). */
  ticket?: string;
  /** An agent is changing this scene right now. */
  live?: boolean;
  /** Until the game loads scene documents, the game scenario that shows this scene. */
  scenario?: string;
};

const FIXTURES: Record<string, readonly Omit<SceneCard, 'title'>[]> = {
  'dusk-helm': [
    { id: 'graveyard-landmark', rev: 7, author: 'kevin', scenario: 'graveyard-landmark' },
    { id: 'lush-fields', rev: 3, author: 'agent:1208', scenario: 'lush-fields' },
    { id: 'goblin-cave', rev: 5, author: 'agent:1208', live: true, scenario: 'goblin-cave' },
    { id: 'miniboss-arena', rev: 2, author: 'agent:1208', scenario: 'miniboss-arena' },
  ],
};

/** `source` is the page's `?scenes=` value. */
export async function loadScenes(gameId: string, source: string | null): Promise<SceneCard[]> {
  if (source === 'fixture') return (FIXTURES[gameId] ?? []).map((scene) => ({ ...scene, title: sceneTitle(scene.id) }));
  try {
    const { scenes } = await getEditorScenes(gameId);
    return scenes.map(({ id, rev, author, ticket }) => ({ id, title: sceneTitle(id), rev, author, ticket }));
  } catch {
    /* A game with no checkout to read has no scenes to list. */
    return [];
  }
}

/**
 * The scenarios the running build declares (#1281) that no scene shows yet, as cards that start the game there. Agents
 * add a scenario for each slice they build.
 */
export function scenarioCards(scenarios: readonly string[], scenes: readonly SceneCard[]): SceneCard[] {
  const shown = new Set(scenes.flatMap((scene) => [scene.id, scene.scenario]));
  return scenarios
    .filter((name) => !shown.has(name))
    .map((name) => ({ id: name, title: sceneTitle(name.replace('/', ' ')), rev: 0, author: 'agent:', scenario: name }));
}

/** Who changed the scene, its revision and the ticket that started it. */
export function sceneChipLabel(card: SceneCard): string {
  const who = card.live
    ? 'an agent is changing it'
    : card.author.startsWith('agent:')
      ? 'changed by an agent'
      : 'changed by you';
  return [card.title, who, card.rev > 0 && `revision ${card.rev}`, card.ticket && `from ticket ${card.ticket}`]
    .filter(Boolean)
    .join(', ');
}

/** Scene ids are readable slugs (`goblin-cave`); the card shows them as words. */
export function sceneTitle(id: string): string {
  const words = id.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The editor opened on one scene (#1212): what a review card and `gm scene push` link to. */
export function sceneEditorPath(gameId: string, scene: string, rev?: number): string {
  const query = new URLSearchParams({ mode: 'edit', scene });
  if (rev !== undefined) query.set('rev', String(rev));
  return `/g/${encodeURIComponent(gameId)}?${query}`;
}
