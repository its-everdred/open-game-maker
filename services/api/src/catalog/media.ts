import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative } from 'node:path';

import {
  atlasExtractedRoot,
  cardById,
  isAtlasSpriteId,
  packOf,
  readAtlasRgba,
  type CatalogIndex,
  type CatalogMediaRole,
  type ResolvedCard,
} from '@ogm/asset-cards';
import { Hono } from 'hono';
import sharp from 'sharp';

import { requirePrincipal } from '../app/principal.js';
import type { ApiBindings } from '../app/types.js';
import { streamMedia, type MediaFile } from './byte-range.js';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.fbx': 'application/octet-stream',
  '.obj': 'text/plain',
};
const PREVIEWS = new Set(['thumb', 'sheet', 'waveform', 'clip', 'specimen', 'diorama', 'loop']);

/** Resolve only a named file from the indexed card, confined to the library root. */
export async function catalogMediaFile(root: string, card: ResolvedCard, role: string): Promise<MediaFile | undefined> {
  if (card.status === 'quarantined' || card.status === 'rejected' || !card.resolved.rights.uses.length) return;
  let path: string | undefined;
  if (role === 'source' && card.resolved.rights.uses.includes('in-game')) {
    const pack = packOf(card.id);
    const version = /@([^@/]+)$/.exec(card.id)?.[1];
    const primary = card.source?.files.find((file) => file.role === 'primary');
    if (
      pack &&
      version &&
      version !== '.' &&
      version !== '..' &&
      primary &&
      !isAbsolute(primary.path) &&
      !primary.path.split(/[\\/]/).includes('..')
    ) {
      path = join('packs', pack, version, 'extracted', primary.path);
    }
  } else if (PREVIEWS.has(role)) {
    path = card.previews?.[role as Exclude<CatalogMediaRole, 'source'>];
  }
  return role === 'source' ? safeSourceFile(root, path) : safeMediaFile(root, path);
}

/** Some older cards omit one vendor wrapper directory. Accept only a unique suffix match. */
async function safeSourceFile(root: string, path: string | undefined): Promise<MediaFile | undefined> {
  if (!path) return;
  const match = /^(packs\/[a-z0-9][a-z0-9-]*\/[^/]+\/extracted)\/(.+)$/.exec(path);
  if (!match || match[1]!.split('/').includes('..') || match[2]!.split('/').includes('..')) return;
  try {
    const base = await realpath(root);
    const extracted = join(base, match[1]!);
    const [info, resolved] = await Promise.all([lstat(extracted), realpath(extracted)]);
    const within = relative(base, resolved);
    if (!info.isDirectory() || info.isSymbolicLink() || within.startsWith('..') || isAbsolute(within)) return;
    const contained = (file: MediaFile | undefined) => {
      if (!file) return undefined;
      const local = relative(resolved, file.path);
      return local.startsWith('..') || isAbsolute(local) ? undefined : file;
    };
    const direct = contained(await safeMediaFile(root, path));
    if (direct) return direct;
    const entries = await readdir(resolved, { recursive: true });
    const matches = entries.filter((entry) => entry === match[2] || entry.endsWith(`/${match[2]}`));
    if (matches.length !== 1) return;
    return contained(await safeMediaFile(root, join(match[1]!, matches[0]!)));
  } catch {
    return;
  }
}

async function safeMediaFile(root: string, path: string | undefined): Promise<MediaFile | undefined> {
  if (!path || isAbsolute(path) || path.split(/[\\/]/).includes('..')) return;
  const mime = MIME[extname(path).toLowerCase()];
  if (!mime) return;
  try {
    const base = await realpath(root);
    const candidate = join(base, path);
    const [info, resolved] = await Promise.all([lstat(candidate), realpath(candidate)]);
    const within = relative(base, resolved);
    if (!info.isFile() || info.isSymbolicLink() || within.startsWith('..') || isAbsolute(within)) return;
    return { path: resolved, bytes: (await stat(resolved)).size, mime };
  } catch {
    return;
  }
}

async function atlasThumbnail(
  root: string,
  id: string,
  cards: NonNullable<CatalogIndex['atlas']>['cards'],
): Promise<Response | undefined> {
  if (!isAtlasSpriteId(id)) return;
  const card = cardById(root, cards, id);
  const collection = card?.collection ? cards.collections[card.collection] : undefined;
  if (
    !card ||
    !card.resolved.rights.uses.length ||
    card.status === 'quarantined' ||
    card.status === 'rejected' ||
    collection?.status === 'quarantined' ||
    collection?.status === 'rejected'
  )
    return;
  try {
    const base = await realpath(root);
    const extracted = atlasExtractedRoot(base);
    if ((await realpath(extracted)) !== extracted) return;
    for (const name of ['tokens.npy', 'palette.npy']) {
      const path = join(extracted, name);
      const [info, resolved] = await Promise.all([lstat(path), realpath(path)]);
      if (!info.isFile() || info.isSymbolicLink() || resolved !== path) return;
    }
    const row = Number(id.slice(id.lastIndexOf('/') + 1, id.lastIndexOf('@')));
    const pixels = readAtlasRgba(extracted, row);
    const png = await sharp(pixels, { raw: { width: 16, height: 16, channels: 4 } })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300' },
    });
  } catch {
    return;
  }
}

export function catalogMediaRoutes(
  assetsRoot: string | undefined,
  index: () => Promise<CatalogIndex | undefined>,
): Hono<ApiBindings> {
  return new Hono<ApiBindings>().get('/assets/:id/media/:role', async (c) => {
    requirePrincipal(c, ['user']);
    if (!assetsRoot) return c.json({ error: 'not_found' }, 404);
    const catalogue = await index().catch(() => undefined);
    if (!catalogue) return c.json({ error: 'catalog_unavailable' }, 503);
    const cards = catalogue?.atlas?.cards;
    if (!cards) return c.json({ error: 'not_found' }, 404);
    if (c.req.param('role') === 'thumb') {
      const thumbnail = await atlasThumbnail(assetsRoot, c.req.param('id'), cards);
      if (thumbnail) return thumbnail;
    }
    const recovered = catalogue.recovered.get(c.req.param('id'));
    const role = c.req.param('role');
    let file: MediaFile | undefined;
    if (recovered?.rights.uses.length) {
      const path =
        role === 'source' && recovered.rights.uses.includes('in-game')
          ? recovered.sourcePath
          : PREVIEWS.has(role)
            ? recovered.previews[role as Exclude<CatalogMediaRole, 'source'>]
            : undefined;
      file = role === 'source' ? await safeSourceFile(assetsRoot, path) : await safeMediaFile(assetsRoot, path);
    }
    if (!file) return c.json({ error: 'not_found' }, 404);
    return streamMedia(file, c.req.header('range'));
  });
}
