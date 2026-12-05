import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SCENARIO_NAME } from '@ogm/contracts';
import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { workspaceRoot } from '../../outbox.js';
import { reviewScreens, SCREEN } from '../../look/screens.js';
import { captureDesign, designUrl, serveDesign } from '../../look/parity-design.js';
import { captureLive } from '../../look/parity-live.js';
import { scoreParityFrame, type ParityReport } from '../../look/parity-parts.js';
import { image } from '../../look/score.js';
import { cleanHead } from '../../look/run-provenance.js';
import { decisionsAtHead } from '../../look/parity-check.js';
import { readEnvFile } from '../publish/index.js';
import { rejectSymlinkDirectories } from '../capture/shell.js';

export const command: GmCommand = {
  name: 'design parity',
  summary: 'compare an approved screen design with a live game',
  usage: '--game <slug> --screen <id> [--build <id> | --dist <dir>] [--sizes 390x844,844x390] [--out <dir>]',
  flags: {
    game: { type: 'string', help: 'game slug' },
    screen: { type: 'string', help: 'screen id' },
    build: { type: 'string', help: 'published build id' },
    dist: { type: 'string', help: 'local game build' },
    sizes: { type: 'string', help: 'comma-separated CSS viewport sizes' },
    out: { type: 'string', help: 'output directory' },
  },
  async run(ctx, args, flags) {
    const slug = flags.game,
      screen = flags.screen;
    if (
      args.length ||
      typeof slug !== 'string' ||
      !SCREEN.test(slug) ||
      typeof screen !== 'string' ||
      !SCREEN.test(screen) ||
      (typeof flags.build === 'string' && typeof flags.dist === 'string')
    )
      throw new UsageError('provide game and screen; build and dist cannot be combined', 'gm help design parity');
    if (typeof flags.build === 'string' && !/^[A-Za-z0-9_-]+$/.test(flags.build))
      throw new UsageError('invalid build id', 'gm help design parity');
    const sizes = String(flags.sizes ?? '390x844,844x390')
      .split(',')
      .map((value) => {
        const match = /^(\d{2,4})x(\d{2,4})$/.exec(value);
        if (
          !match ||
          Number(match[1]) < 1 ||
          Number(match[2]) < 1 ||
          Number(match[1]) > 4096 ||
          Number(match[2]) > 4096
        )
          throw new UsageError('invalid viewport size', 'gm help design parity');
        return { width: Number(match[1]), height: Number(match[2]) };
      });
    if (sizes.length > 10 || new Set(sizes.map(({ width, height }) => `${width}x${height}`)).size !== sizes.length)
      throw new UsageError('viewport sizes must be unique and at most ten', 'gm help design parity');
    const root = workspaceRoot(ctx.cwd),
      game = resolve(root, 'games', slug);
    const entry = reviewScreens(game).find((item) => item.name === screen);
    if (!entry?.source || !entry.target)
      throw new UsageError('screen needs an approved target and design source', 'record both in review/decisions.json');
    if (entry.scenario && !SCENARIO_NAME.test(entry.scenario))
      throw new UsageError('invalid scenario', 'fix review/decisions.json');
    const target = resolve(game, entry.target),
      source = resolve(game, entry.source);
    if (!existsSync(target) || !existsSync(source))
      throw new UsageError('target or design source is missing', 'fix review/decisions.json');
    const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
    const sourceHash = hash(source),
      targetHash = hash(target);
    const requestedOut = resolve(
      ctx.cwd,
      typeof flags.out === 'string' ? flags.out : join(game, 'look', 'parity', screen),
    );
    let ancestor = requestedOut;
    while (!existsSync(ancestor)) ancestor = dirname(ancestor);
    const out = resolve(realpathSync(ancestor), relative(ancestor, requestedOut));
    rejectSymlinkDirectories(out);
    mkdirSync(out, { recursive: true });
    rmSync(join(out, 'parity.json'), { force: true });
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const dirty = cleanHead(root) !== head || !decisionsAtHead(root, game);
    const verify = await import('@ogm/gm-verify');
    const slot = await verify.acquireSlot({ runtimeDir: ctx.config.runtimeDir });
    let browser: Awaited<ReturnType<typeof verify.launchWebkit>> | undefined;
    let designServer: Awaited<ReturnType<typeof serveDesign>> | undefined;
    let gameServer: Awaited<ReturnType<typeof verify.serveStatic>> | undefined;
    let shellServer: Awaited<ReturnType<typeof verify.serveStatic>> | undefined;
    try {
      designServer = await serveDesign(root);
      const design = designUrl(designServer.url, root, source);
      let live: string, storage: string | undefined;
      if (typeof flags.build !== 'string') {
        gameServer = await verify.serveStatic(
          typeof flags.dist === 'string' ? resolve(ctx.cwd, flags.dist) : join(game, 'dist'),
          { game: true },
        );
        const gameUrl = new URL(gameServer.url);
        if (entry.scenario) gameUrl.searchParams.set('scenario', entry.scenario);
        const shellDir = join(dirname(fileURLToPath(import.meta.resolve('@ogm/gm-verify'))), 'shell');
        shellServer = await verify.serveStatic(shellDir);
        live = verify.hostFrameUrl(shellServer.url, gameUrl.href, 'mobile', slug);
      } else {
        const home = ctx.home ?? homedir();
        const envDir = ctx.env?.OGM_ENV_DIR || join(home, '.config', 'ogm', 'env');
        const origin = ctx.env?.OGM_APP_ORIGIN || readEnvFile(join(envDir, 'api.env')).OGM_APP_ORIGIN;
        if (!origin) throw new Error('OGM_APP_ORIGIN is required for published capture');
        const url = new URL(`/play/${encodeURIComponent(slug)}`, origin);
        url.searchParams.set('build', flags.build as string);
        if (entry.scenario) url.searchParams.set('scenario', entry.scenario);
        live = url.href;
        storage = ctx.env?.OGM_QA_STORAGE || join(home, '.config', 'ogm', 'qa', 'storage.json');
        if (!existsSync(storage)) throw new Error('signed-in QA storage is required for published capture');
      }
      browser = await verify.launchWebkit();
      const frames: ParityReport['frames'] = [];
      for (const { width, height } of sizes) {
        const mock = await captureDesign(browser, design, width, height);
        const actual = await captureLive(
          browser,
          live,
          width,
          height,
          entry.scenario,
          storage,
          typeof flags.build === 'string' ? flags.build : undefined,
        );
        const [a, b] = await Promise.all([image(mock.image), image(actual.image)]);
        const sheet = `parity-${screen}-${width}x${height}.png`;
        const sheetPath = join(out, sheet);
        try {
          if (lstatSync(sheetPath).isSymbolicLink()) throw new Error('parity sheet is a symlink');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        frames.push({ ...scoreParityFrame(mock.parts, actual.parts, a, b), sheet });
        const targetImage = await sharp(target)
          .resize(width, height, { fit: 'contain', background: '#000' })
          .png()
          .toBuffer();
        const labels = Buffer.from(
          `<svg width="${width * 3}" height="30"><rect width="100%" height="100%" fill="#111"/><g fill="white" font-family="sans-serif" font-size="16"><text x="8" y="21">Mock</text><text x="${width + 8}" y="21">Design</text><text x="${2 * width + 8}" y="21">Live</text></g></svg>`,
        );
        await sharp({ create: { width: width * 3, height: height + 30, channels: 3, background: '#000' } })
          .composite([
            { input: labels, left: 0, top: 0 },
            { input: targetImage, left: 0, top: 30 },
            { input: mock.image, left: width, top: 30 },
            { input: actual.image, left: width * 2, top: 30 },
          ])
          .png()
          .toFile(sheetPath);
      }
      const changed =
        dirty ||
        sourceHash !== hash(source) ||
        targetHash !== hash(target) ||
        cleanHead(root) !== head ||
        !decisionsAtHead(root, game);
      const report: ParityReport = {
        version: 1,
        game: slug,
        screen,
        head,
        build: typeof flags.build === 'string' ? flags.build : null,
        scenario: entry.scenario ?? null,
        sourceHash,
        targetHash,
        frames,
        pass: !changed && frames.every((frame) => frame.pass),
      };
      writeFileSync(join(out, 'parity.json'), JSON.stringify(report, null, 2) + '\n');
      ctx.out(
        `parity ${report.pass ? 'pass' : 'fail'}: ${join(out, 'parity.json')}${changed ? ' (source or tracked files changed)' : ''}`,
      );
      return report.pass ? EXIT.ok : EXIT.failed;
    } finally {
      await Promise.allSettled([browser?.close(), shellServer?.close(), gameServer?.close(), designServer?.close()]);
      slot.release();
    }
  },
};
