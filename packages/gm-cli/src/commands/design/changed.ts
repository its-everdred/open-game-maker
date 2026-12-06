import { execFileSync } from 'node:child_process';
import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { workspaceRoot } from '../../outbox.js';
import { touchedDesignScreens } from '../../look/design-gate.js';

export const command: GmCommand = {
  name: 'design changed',
  summary: 'list the screens with an approved design source that the change since <base> touches',
  usage: '<base>',
  example: 'design changed origin/main',
  flags: {},
  async run(ctx, args) {
    if (args.length !== 1) throw new UsageError('provide one base revision', 'gm help design changed');
    const root = workspaceRoot(ctx.cwd);
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', `${args[0]!}^{commit}`], { cwd: root, stdio: 'ignore' });
    } catch {
      throw new UsageError(`unknown base revision ${args[0]!}`, 'gm help design changed');
    }
    const screens = touchedDesignScreens(root, args[0]!);
    if (ctx.json) ctx.out(JSON.stringify(screens));
    else for (const { game, screen } of screens) ctx.out(`${game} ${screen}`);
    return EXIT.ok;
  },
};
