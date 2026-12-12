import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const resolve = (path) => fileURLToPath(new URL(path, import.meta.url));
const output = resolve('../dist/host.js');
const packageDirectory = resolve('../');
const result = await build({
  absWorkingDir: packageDirectory,
  entryPoints: ['js/host/main.ts'],
  alias: {
    '@gm/device-sync/device': resolve('../../device-sync/src/device.ts'),
    '@ogm/contracts/bridge-limits': resolve('../../contracts/src/bridge-limits.ts'),
    '@ogm/contracts/host-buttons': resolve('../../contracts/src/host-buttons.ts'),
  },
  outfile: output,
  bundle: true,
  format: 'iife',
  platform: 'neutral',
  target: 'es2020',
  minify: true,
  metafile: true,
  write: false,
});
const illegalInput = Object.keys(result.metafile.inputs).find((name) => /(?:^|[/+])zod(?:[/@]|$)/.test(name));
if (illegalInput) throw new Error(`The Mini host contains Zod: ${illegalInput}`);
const bundle = result.outputFiles[0].contents;
if (bundle.byteLength > 200_000) throw new RangeError(`The Mini host exceeds 200,000 bytes: ${bundle.byteLength}`);
await mkdir(resolve('../dist/'), { recursive: true });
await writeFile(output, bundle);
console.log(`Mini host: ${bundle.byteLength} bytes, no Zod`);
