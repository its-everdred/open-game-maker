import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { ZipReader } from '../../assets-export/zip-read.js';
import { UsageError, type GmCommand } from '../../command.js';
import { layoutFlags, readLayoutTarget, reportLayout } from '../../handheld/cli.js';
import { listLayoutFiles } from '../../handheld/layout.js';
import { validateLayout } from '../../handheld/validate.js';

const USAGE = 'gm export handheld validate [--fw <firmware> | --target libretro --variant <id>] <root|zip>';

export const command: GmCommand = {
  name: 'export handheld validate',
  summary: 'Check an SD-card export directory or ZIP against its firmware',
  usage: '[--fw <firmware> | --target libretro --variant <id>] <root|zip>',
  flags: layoutFlags,
  async run(ctx, args, flags) {
    if (args.length !== 1) throw new UsageError('Provide exactly one SD directory or ZIP', USAGE);
    const target = readLayoutTarget(flags, USAGE);
    const identity = typeof target === 'string' ? {} : target;
    const path = resolve(ctx.cwd, args[0]!);
    const problems = await validateLayout(path, target);
    if (problems.length) return reportLayout(ctx, [], problems, identity);
    if ((await stat(path)).isDirectory()) return reportLayout(ctx, await listLayoutFiles(path), [], identity);
    const zip = await ZipReader.open(path);
    try {
      return reportLayout(ctx, zip.entries.map(({ name }) => name).sort(), [], identity);
    } finally {
      await zip.close();
    }
  },
};
