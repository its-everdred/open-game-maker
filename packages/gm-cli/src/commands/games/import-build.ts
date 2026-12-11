import { resolve } from 'node:path';

import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { printJson } from '../../context.js';
import { buildImport } from '../../external-import/import.js';

export const command: GmCommand = {
  name: 'games import-build',
  summary: 'run a reviewed import recipe and record the artifact',
  usage: '--checkout <path>',
  flags: { checkout: { type: 'string', help: 'standalone imported checkout' } },
  async run(ctx, args, flags) {
    if (args.length || typeof flags.checkout !== 'string')
      throw new UsageError('checkout is required', 'gm help games import-build');
    const result = await buildImport(resolve(ctx.cwd, flags.checkout), ctx.env ?? {});
    if (ctx.json) printJson(ctx, result);
    else ctx.out(`built ${result.fork.repository} at ${result.sourceRevision}; artifact ${result.artifact?.sha256}`);
    return EXIT.ok;
  },
};
