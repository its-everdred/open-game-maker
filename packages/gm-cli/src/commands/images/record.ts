import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { workspaceRoot } from '../../outbox.js';

type ImageRecord = { kind?: unknown; out?: unknown; file?: unknown };

function hash(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function workspaceFile(root: string, cwd: string, path: string): { absolute: string; relative: string } {
  const absolute = realpathSync(resolve(cwd, path));
  const local = relative(root, absolute);
  if (!local || local === '..' || local.startsWith(`..${sep}`) || local.split(sep).includes('.gm'))
    throw new Error('image and source record must be inside the workspace outside .gm');
  return { absolute, relative: local.split(sep).join('/') };
}

export const command: GmCommand = {
  name: 'images record',
  summary: 'record source provenance for a composite image',
  usage: '<composite> --from <image-record.json>',
  example: 'images record review/title.png --from review/title-source.json',
  flags: {
    from: { type: 'string', help: 'image generation record that produced the source art' },
  },
  async run(ctx, args, flags) {
    if (args.length !== 1 || typeof flags.from !== 'string' || !flags.from)
      throw new UsageError('provide one composite and --from <image-record.json>', 'gm help images record');
    try {
      const root = realpathSync(workspaceRoot(ctx.cwd));
      const image = workspaceFile(root, ctx.cwd, args[0]!);
      const source = workspaceFile(root, ctx.cwd, flags.from);
      const imageBytes = readFileSync(image.absolute);
      const recordBytes = readFileSync(source.absolute);
      const record = JSON.parse(recordBytes.toString('utf8')) as ImageRecord;
      if (record.kind !== 'image' || typeof record.out !== 'string' || typeof record.file !== 'string')
        throw new Error('source record is not an image-generation record');
      const generated = workspaceFile(root, root, resolve(root, record.out, record.file));
      const sourceImage = readFileSync(generated.absolute);
      const provenance = {
        source_record: source.relative,
        record_sha256: hash(recordBytes),
        source_image_sha256: hash(sourceImage),
        image_sha256: hash(imageBytes),
      };
      writeFileSync(`${image.absolute}.provenance.json`, `${JSON.stringify(provenance, null, 2)}\n`, { flag: 'wx' });
      if (ctx.json) ctx.out(JSON.stringify({ image: image.relative, ...provenance }));
      else ctx.out(`recorded image provenance: ${image.relative}`);
      return EXIT.ok;
    } catch (error) {
      ctx.err(error instanceof Error ? error.message : String(error));
      return EXIT.failed;
    }
  },
};
