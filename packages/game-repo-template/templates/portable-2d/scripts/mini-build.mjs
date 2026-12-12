import { rename } from 'node:fs/promises';
import { build } from 'esbuild';

await rename('dist-mini/mini.html', 'dist-mini/index.html');
await build({
  entryPoints: ['src/mini-prelude.ts'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  outfile: 'dist-mini/gm-mini-prelude.js',
});
