import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const revision = 'c1dbef8c44ba6969cab77bb70cd2c20550ab2c8b';
const contracts = 'vendor/core/d535be9b6e52/ogm-contracts.tgz';
const here = dirname(fileURLToPath(import.meta.url));
const output = process.argv[2];
const source = process.env.OGM_BLOBS_SOURCE;
if (!output || !source) {
  throw new Error(`Usage: OGM_BLOBS_SOURCE=<open-games checkout with ${revision}> node build-blobs.mjs <output.js>`);
}

function replaceCall(source, target, replacement) {
  if (source.split(target).length !== 2) throw new Error(`Expected one pinned Blobs call: ${target}`);
  return source.replace(target, replacement);
}

const scratch = await mkdtemp(join(tmpdir(), 'ogm-blobs-spike-'));
try {
  const archive = join(scratch, 'blobs.tar');
  const blobs = join(scratch, 'games/blobs');
  const stagedContracts = join(scratch, 'node_modules/@ogm/contracts');
  const nodePaths = [join(scratch, 'node_modules'), resolve(here, '../../../node_modules')];

  // Read the pinned Git objects so local edits or a newer game checkout cannot
  // silently change the workload. No game source is copied into this repo.
  execFileSync(
    'git',
    [
      '-C',
      source,
      'archive',
      '-o',
      archive,
      revision,
      'games/blobs/src',
      'games/blobs/design/game/level.json',
      contracts,
    ],
    { stdio: 'inherit' },
  );
  execFileSync('tar', ['-xf', archive, '-C', scratch], { stdio: 'inherit' });
  await mkdir(stagedContracts, { recursive: true });
  execFileSync('tar', ['-xzf', join(scratch, contracts), '--strip-components=1', '-C', stagedContracts], {
    stdio: 'inherit',
  });

  const runner = join(blobs, 'src/features/cpu/autoplay.ts');
  let instrumentation = await readFile(runner, 'utf8');
  instrumentation = replaceCall(
    instrumentation,
    'const frame: ActionFrame | null = controller.frame(view);',
    `const start = performance.now();
      const frame: ActionFrame | null = controller.frame(view);
      const elapsed = performance.now() - start;
      const player = state.players.get(entry.seat);
      if (player) recordCpuFrame(elapsed, player.board);`,
  );
  instrumentation = replaceCall(
    instrumentation,
    'stepMatch(state, lifecycle, attackSpec, rulesets, undefined, matchEvents);',
    `const start = performance.now();
    stepMatch(state, lifecycle, attackSpec, rulesets, undefined, matchEvents);
    recordRules(performance.now() - start);`,
  );
  await writeFile(runner, `import { recordCpuFrame, recordRules } from '@bringup/metrics';\n${instrumentation}`);

  await build({
    stdin: {
      contents: "import { installSpikeClone } from './clone.ts'; installSpikeClone(); require('./blobs-spike.ts');",
      resolveDir: here,
      sourcefile: 'blobs-entry.ts',
      loader: 'ts',
    },
    outfile: resolve(output),
    bundle: true,
    minify: true,
    format: 'iife',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    target: 'es2023',
    nodePaths,
    alias: { '@blobs': join(blobs, 'src'), '@bringup/metrics': join(here, 'blobs-metrics.ts') },
    define: { BLOBS_SOURCE_REVISION: JSON.stringify(revision) },
  });
} finally {
  await rm(scratch, { recursive: true, force: true });
}
