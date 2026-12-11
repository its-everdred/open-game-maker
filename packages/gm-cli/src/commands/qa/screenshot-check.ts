import { resolve } from 'node:path';
import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { checkScreenshots } from '../../screenshot-freshness.js';

export const command: GmCommand = {
  name: 'qa screenshot-check',
  summary: 'check screenshot evidence against the latest successful publish',
  usage: '<slug> --out <private directory> --ledger <publish ledger>',
  flags: {
    out: { type: 'string', help: 'private screenshot root' },
    ledger: { type: 'string', help: 'publish ledger JSONL' },
  },
  async run(ctx, args, flags) {
    if (args.length !== 1 || typeof flags.out !== 'string' || typeof flags.ledger !== 'string')
      throw new UsageError('slug, out and ledger are required', 'gm help qa screenshot-check');
    const failures = checkScreenshots(resolve(ctx.cwd, flags.out), args[0]!, resolve(ctx.cwd, flags.ledger));
    for (const failure of failures) ctx.err(failure);
    if (failures.length) return EXIT.failed;
    ctx.out(`capture evidence current for ${args[0]}; published image slots are not checked`);
    return EXIT.ok;
  },
};
