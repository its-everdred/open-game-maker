import sharp from 'sharp';
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
const refs = 'assets-local/review/glass-refs-20261129';
const output = 'assets-local/review/glass-1578-coded-mock';
await mkdir(output, { recursive: true });
for (const theme of ['dark', 'light']) {
  const layers = [];
  let top = 45;
  for (const name of (await readdir(refs)).filter((n) => n.startsWith(`${theme}-`)).sort()) {
    const input = await sharp(path.join(refs, name))
      .resize({ width: 400, height: 230, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    const meta = await sharp(input).metadata();
    layers.push({ input, left: 20, top });
    top += meta.height + 20;
  }
  const input = await sharp(path.join(process.env.TMPDIR, `glass-${theme}.png`))
    .resize({ width: 700, height: 844, fit: 'inside' })
    .png()
    .toBuffer();
  layers.push({ input, left: 470, top: 45 });
  await sharp({ create: { width: 1200, height: Math.max(900, top + 20), channels: 3, background: '#eeeeee' } })
    .composite(layers)
    .jpeg({ quality: 92 })
    .toFile(path.join(output, `${theme}-comparison.jpg`));
}
