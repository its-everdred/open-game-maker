import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { printJson } from '../../context.js';

export const command: GmCommand = {
  name: 'qa review-play',
  summary: 'check a review Play URL for 60 seconds in iPhone-size WebKit',
  usage: '<url> [--storage-state <file>]',
  example: 'qa review-play https://app.example/live/game/123?scenario=play --storage-state qa.json',
  flags: {
    'storage-state': { type: 'string', help: 'Playwright signed-in storage state' },
  },
  async run(ctx, args, flags) {
    if (args.length !== 1 || !URL.canParse(args[0]!) || !['https:', 'http:'].includes(new URL(args[0]!).protocol))
      throw new UsageError('one HTTP(S) Play URL is required', 'gm help qa review-play');
    const verify = await import('@ogm/gm-verify');
    const slot = await verify.acquireSlot({ runtimeDir: ctx.config.runtimeDir });
    try {
      const result = await verify.checkReviewPlay(args[0]!, flags['storage-state'] as string | undefined);
      if (ctx.json) printJson(ctx, result);
      else {
        ctx.out(`${result.verdict}: ${result.reason ?? 'iPhone WebKit survived 60 seconds'}`);
        if (result.scenarioUnchecked) ctx.out(result.scenarioUnchecked);
      }
      return result.verdict === 'pass' ? EXIT.ok : EXIT.failed;
    } finally {
      slot.release();
    }
  },
};
