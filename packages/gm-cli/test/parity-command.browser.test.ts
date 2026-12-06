import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { gm } from './helpers.js';

it('writes a measured failing report and labelled sheet through the CLI', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gm-parity-command-'));
  const game = join(root, 'games', 'demo'),
    dist = join(game, 'dist');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: root,
      stdio: 'ignore',
    });
  try {
    mkdirSync(join(game, 'review'), { recursive: true });
    mkdirSync(join(dist, 'design'), { recursive: true });
    writeFileSync(join(root, '.gitignore'), 'dist/\n');
    writeFileSync(join(game, 'gm.manifest.json'), JSON.stringify({ id: 'demo' }));
    writeFileSync(
      join(game, 'board.html'),
      '<meta name="viewport" content="width=390"><style>body{margin:0;background:red}div{width:40px;height:40px}</style><div data-part="board"></div>',
    );
    await sharp({ create: { width: 390, height: 844, channels: 3, background: 'red' } })
      .png()
      .toFile(join(game, 'target.png'));
    writeFileSync(
      join(game, 'review/decisions.json'),
      JSON.stringify({ screens: { board: { source: 'board.html', target: 'target.png' } } }),
    );
    writeFileSync(join(dist, 'index.html'), '<script type="module" src="./main.js"></script>');
    writeFileSync(join(dist, 'design/design.json'), '{}');
    const core = fileURLToPath(new URL('../../sdk/src/core/index.ts', import.meta.url));
    const fixture = fileURLToPath(new URL('../../sdk/src/test/fixtures/counter-game.ts', import.meta.url));
    await build({
      stdin: {
        contents: `import {boot,reportParts} from ${JSON.stringify(core)}; import {createCounterGame} from ${JSON.stringify(fixture)};
      const runtime = await boot(createCounterGame().module,{hostOrigin:new URL(document.referrer).origin,build:'published'});
      reportParts(() => ({board:{x:3,y:0,w:40,h:40}})); runtime.hooks.ready=true;`,
        resolveDir: game,
        loader: 'ts',
      },
      outfile: join(dist, 'main.js'),
      bundle: true,
      format: 'esm',
      platform: 'browser',
      define: { __GM_BUILD__: '"published"' },
      logLevel: 'silent',
    });
    git('init');
    git('add', '-A');
    git('commit', '-m', 'fixture');
    const run = await gm(
      [
        'design',
        'parity',
        '--game',
        'demo',
        '--screen',
        'board',
        '--dist',
        dist,
        '--sizes',
        '390x844,844x390',
        '--out',
        'shots/parity',
      ],
      { cwd: root },
    );
    expect(run.code).toBe(1);
    const out = join(game, 'look/parity/board');
    const report = JSON.parse(readFileSync(join(out, 'parity.json'), 'utf8'));
    expect(readFileSync(join(root, 'shots/parity/parity.json'), 'utf8')).toBe(
      readFileSync(join(out, 'parity.json'), 'utf8'),
    );
    expect(report).toMatchObject({
      game: 'demo',
      screen: 'board',
      pass: false,
      frames: [{ parts: { board: { pass: false } }, sheet: 'parity-board-390x844.png' }],
      /* The artboard is drawn 390 wide: landscape is reported, not captured or failed. */
      notDesigned: ['844x390'],
    });
    expect(report.frames).toHaveLength(1);
    expect(run.out.join('\n')).toContain('not-designed: 844x390');
    expect((await sharp(join(out, report.frames[0].sheet)).metadata()).width).toBe(1170);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 120_000);
