import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { handheldFirmwareSchema, type HandheldFirmware } from '@ogm/contracts/handheld';
import { LIBRETRO_VARIANTS, isLibretroVariant } from '@ogm/contracts/libretro';

import { EXIT, UsageError, type GmContext } from '../command.js';
import type { LayoutTarget } from './layout.js';
import type { LayoutProblem } from './validate.js';

export const firmwareFlag = { type: 'string', default: 'spruce', help: 'spruce, onion, allium or minui' } as const;
export const layoutFlags = {
  fw: { type: 'string', help: `${firmwareFlag.help} (default spruce)` },
  target: { type: 'string', help: 'miyoo-mini or libretro' },
  variant: { type: 'string', help: `libretro firmware and model: ${Object.keys(LIBRETRO_VARIANTS).join(', ')}` },
} as const;

export function readFirmware(value: unknown, suggestion: string): HandheldFirmware {
  const firmware = handheldFirmwareSchema.safeParse(value ?? 'spruce');
  if (!firmware.success) throw new UsageError('Unknown firmware', suggestion);
  return firmware.data;
}

export function readLayoutTarget(flags: Record<string, unknown>, suggestion: string): LayoutTarget {
  if (flags.target === 'libretro') {
    if (flags.fw !== undefined || !isLibretroVariant(flags.variant))
      throw new UsageError('Libretro needs an exact --variant and uses no --fw', suggestion);
    return { target: 'libretro', variant: flags.variant };
  }
  if (flags.target !== undefined && flags.target !== 'miyoo-mini')
    throw new UsageError('Unknown handheld export target', suggestion);
  if (flags.variant !== undefined) throw new UsageError('--variant requires --target libretro', suggestion);
  return readFirmware(flags.fw, suggestion);
}

export async function stageHandheld(output?: string): Promise<string> {
  const parent = output ? dirname(output) : tmpdir();
  await mkdir(parent, { recursive: true });
  return mkdtemp(join(parent, '.ogm-handheld-'));
}

export function reportLayout(ctx: GmContext, files: string[], problems: LayoutProblem[], metadata = {}): number {
  if (ctx.json) ctx.out(JSON.stringify({ ok: problems.length === 0, files, problems, ...metadata }));
  else if (problems.length) for (const { code, path, detail } of problems) ctx.err(`${code}: ${path}: ${detail}`);
  else ctx.out(`Validated handheld layout (${files.length} files)`);
  return problems.length ? EXIT.failed : EXIT.ok;
}
