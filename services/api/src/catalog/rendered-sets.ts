import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';

import { z } from 'zod';

const id = z
  .string()
  .max(70)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const setSchema = z.object({
  id,
  label: z.string().min(1).max(200),
  traits: z.object({ texture_style: z.string().min(1), judgment: z.string().min(1) }),
  packs: z
    .array(
      z.object({
        id,
        title: z.string().min(1).max(200),
        visual_option: z.string().optional(),
        preview: z.object({ phone: z.string().nullable().optional() }).optional(),
      }),
    )
    .min(1)
    .max(20),
});
export type RenderedSet = z.infer<typeof setSchema>;

/** These host-local sets contain only references; pack cards remain the authority on rights. */
export async function renderedSets(root: string | undefined): Promise<RenderedSet[]> {
  if (!root) return [];
  let base: string;
  try {
    base = await realpath(root);
  } catch {
    return [];
  }
  const result: RenderedSet[] = [];
  for (const name of ['realistic-3d-fantasy', 'stylized-nature']) {
    try {
      const file = join(base, 'sets', name, 'set.card.json');
      const resolved = await realpath(file);
      const inside = relative(base, resolved);
      if (inside.startsWith('..') || isAbsolute(inside) || resolved !== file) continue;
      const parsed = setSchema.safeParse(JSON.parse(await readFile(file, 'utf8')));
      if (
        parsed.success &&
        parsed.data.id === name &&
        new Set(parsed.data.packs.map((pack) => pack.id)).size === parsed.data.packs.length
      )
        result.push(parsed.data);
    } catch {
      // An absent or malformed local set is not a creation choice.
    }
  }
  return result;
}
