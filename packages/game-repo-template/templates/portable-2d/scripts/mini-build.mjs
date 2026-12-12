import { copyFile, cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';

const out = 'dist-mini';
await rm(out, { recursive: true, force: true });
await mkdir(out);
await cp('public', out, { recursive: true });
await copyFile('mini.html', `${out}/index.html`);

await build({
  entryPoints: { game: 'src/main.mini.ts', 'gm-mini-prelude': 'src/mini-prelude.ts' },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  define: { __GM_BUILD__: '"test"' },
  outdir: out,
  minify: true,
});
