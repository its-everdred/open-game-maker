import { existsSync, readFileSync } from 'node:fs';
import { CreatorDecision, type ParityException } from '@ogm/contracts';
import { inventoryFile } from '../decision-inventory.js';
import type { Image, Rect } from './score.js';

/** A creator-approved parity exception as applied and reported: the decision id and his quote travel with it. */
export type AppliedException = { id: string } & ParityException;

/**
 * The parity exceptions recorded for one screen in the game's decision inventory (#2144). Only an answered decision
 * whose answer holds the quote counts; any other entry carrying `parity_exception` is refused, never applied.
 */
export function parityExceptions(
  root: string,
  slug: string,
  screen: string,
): { exceptions: AppliedException[]; errors: string[] } {
  const file = inventoryFile(root, slug);
  if (!existsSync(file)) return { exceptions: [], errors: [] };
  const entries = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  if (!Array.isArray(entries)) return { exceptions: [], errors: ['decision inventory is not an array'] };
  const exceptions: AppliedException[] = [];
  const errors: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null || !('parity_exception' in entry)) continue;
    const parsed = CreatorDecision.safeParse(entry);
    const id = 'id' in entry && typeof entry.id === 'string' ? entry.id : '(no id)';
    if (!parsed.success) {
      errors.push(`parity exception ${id} refused: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`);
      continue;
    }
    const exception = parsed.data.parity_exception!;
    if (exception.screen === screen) exceptions.push({ id: parsed.data.id, ...exception });
  }
  return { exceptions, errors };
}

/** The rects to blank on both sides at one size: each excepted part's design and game box, and the size's regions. */
export function exceptionRects(
  exceptions: AppliedException[],
  width: number,
  height: number,
  design: Record<string, Rect>,
  live: Record<string, Rect>,
): { rects: Rect[]; errors: string[] } {
  const rects: Rect[] = [];
  const errors: string[] = [];
  for (const exception of exceptions) {
    for (const part of exception.parts ?? []) {
      if (!design[part]) errors.push(`parity exception ${exception.id} names part "${part}" the design does not mark`);
      else {
        rects.push(design[part]);
        if (live[part]) rects.push(live[part]);
      }
    }
    for (const { size, ...rect } of exception.regions ?? []) if (size === `${width}x${height}`) rects.push(rect);
  }
  return { rects, errors };
}

/** Blank the rects (clipped to the image) in black, so both sides compare equal there. */
export function maskImage(image: Image, rects: Rect[]): Image {
  const pixels = Buffer.from(image.pixels);
  for (const rect of rects) {
    const left = Math.max(0, Math.floor(rect.x)),
      top = Math.max(0, Math.floor(rect.y));
    const right = Math.min(image.width, Math.ceil(rect.x + rect.w)),
      bottom = Math.min(image.height, Math.ceil(rect.y + rect.h));
    if (right > left)
      for (let row = top; row < bottom; row++)
        pixels.fill(0, (row * image.width + left) * 3, (row * image.width + right) * 3);
  }
  return { ...image, pixels };
}
