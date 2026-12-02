import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { basename } from 'node:path';
import { createHash } from 'node:crypto';

import { ImageProvenance, ReviewSubmission, type ViewportId } from '@ogm/contracts';
import { validateReviewClip } from '@ogm/gm-verify';
import { CommandError, EXIT, UsageError, type GmCommand } from '../../command.js';
import { gameDir, workspaceRoot } from '../../outbox.js';
import { submitReviewRelay } from '../../review-relay.js';
import { putBlob } from '../../blobs.js';
import { buildComposites } from '../../review-composites.js';
import { reviewAudioType, validateReviewAudio } from '../../review-audio.js';

export const command: GmCommand = {
  name: 'review post',
  summary: 'post a review round from a JSON submission',
  usage: '<submission.json> [--allow-long-clip]',
  flags: {
    'allow-long-clip': {
      type: 'boolean',
      default: false,
      help: 'allow a clip over 20 seconds when the ticket requests it',
    },
  },
  async run(ctx, args, flags) {
    if (args.length !== 1) throw new UsageError('provide a submission JSON file', 'gm help review post');
    let input: unknown;
    try {
      input = JSON.parse(readFileSync(args[0]!, 'utf8')) as unknown;
    } catch {
      throw new UsageError('cannot read submission JSON', 'gm help review post');
    }
    const parsed = ReviewSubmission.safeParse(input);
    if (!parsed.success) throw new CommandError(parsed.error.issues.map((issue) => issue.message).join('; '));
    if (parsed.data.media.some((media) => media.kind === 'audio' && !media.ref.startsWith('file:')))
      throw new CommandError('review audio must use a workspace file ref so it can be uploaded and played');
    for (const media of parsed.data.media) {
      if (media.kind === 'build' && media.ref === 'live') media.ref = `live-${parsed.data.id}`;
    }
    /* The creator plays a review in place, so every playable build starts in the slice it reviews (#1281). */
    if (parsed.data.media.some((media) => media.kind === 'build' && !media.scenario))
      throw new UsageError(
        'a playable build item names no scenario',
        'declare the slice in the game\'s scenarios and add "scenario": "<name>" to the build item',
      );
    if (parsed.data.media.some((media) => media.kind === 'build' && !media.notes?.length))
      throw new UsageError(
        'a playable build item carries no playtest notes',
        'add "notes": ["what was checked", "what still needs attention"] to the build item',
      );
    const root = realpathSync(workspaceRoot(ctx.cwd));
    for (const media of parsed.data.media) {
      if (media.kind !== 'still' || !media.ref.startsWith('file:')) continue;
      const candidate = resolve(ctx.cwd, media.ref.slice(5));
      if (!existsSync(candidate)) continue;
      const imagePath = realpathSync(candidate);
      const imageRelative = relative(root, imagePath);
      if (
        !imageRelative ||
        imageRelative === '..' ||
        imageRelative.startsWith(`..${sep}`) ||
        imageRelative.split(sep).includes('.gm')
      )
        throw new CommandError('review media must be inside the workspace');
      const sidecar = `${imagePath}.provenance.json`;
      if (!existsSync(sidecar)) continue;
      const sidecarPath = realpathSync(sidecar);
      const sidecarRelative = relative(root, sidecarPath);
      if (!sidecarRelative || sidecarRelative === '..' || sidecarRelative.startsWith(`..${sep}`))
        throw new CommandError('image provenance must be inside the workspace');
      let provenance: unknown;
      try {
        provenance = JSON.parse(readFileSync(sidecarPath, 'utf8')) as unknown;
      } catch {
        throw new CommandError(`invalid image provenance record: ${sidecarRelative}`);
      }
      const checked = ImageProvenance.safeParse(provenance);
      if (!checked.success) throw new CommandError(`invalid image provenance record: ${sidecarRelative}`);
      const sourcePath = realpathSync(resolve(root, checked.data.source_record));
      const sourceRelative = relative(root, sourcePath);
      if (
        !sourceRelative ||
        sourceRelative === '..' ||
        sourceRelative.startsWith(`..${sep}`) ||
        sourceRelative.split(sep).includes('.gm')
      )
        throw new CommandError(`image provenance source is outside the workspace: ${sidecarRelative}`);
      const imageBytes = readFileSync(imagePath);
      const recordBytes = readFileSync(sourcePath);
      let sourceRecord: { kind?: unknown; out?: unknown; file?: unknown };
      try {
        sourceRecord = JSON.parse(recordBytes.toString('utf8')) as { kind?: unknown; out?: unknown; file?: unknown };
      } catch {
        throw new CommandError(`invalid source image record: ${sourceRelative}`);
      }
      if (
        sourceRecord.kind !== 'image' ||
        typeof sourceRecord.out !== 'string' ||
        typeof sourceRecord.file !== 'string'
      )
        throw new CommandError(`invalid source image record: ${sourceRelative}`);
      const sourceImagePath = realpathSync(resolve(root, sourceRecord.out, sourceRecord.file));
      const sourceImageRelative = relative(root, sourceImagePath);
      if (
        !sourceImageRelative ||
        sourceImageRelative === '..' ||
        sourceImageRelative.startsWith(`..${sep}`) ||
        sourceImageRelative.split(sep).includes('.gm')
      )
        throw new CommandError(`image provenance source image is outside the workspace: ${sidecarRelative}`);
      const sourceImageBytes = readFileSync(sourceImagePath);
      if (
        createHash('sha256').update(imageBytes).digest('hex') !== checked.data.image_sha256 ||
        createHash('sha256').update(recordBytes).digest('hex') !== checked.data.record_sha256 ||
        createHash('sha256').update(sourceImageBytes).digest('hex') !== checked.data.source_image_sha256
      )
        throw new CommandError(`image provenance changed: ${sidecarRelative}`);
      media.provenance = checked.data;
    }
    const slottedStills = parsed.data.media.filter(
      (media): media is Extract<(typeof parsed.data.media)[number], { kind: 'still' }> =>
        media.kind === 'still' && Boolean(media.slot),
    );
    if (parsed.data.category === 'art' && slottedStills.length) {
      if (!slottedStills.some((still) => still.viewport === 'phone-portrait' || !still.viewport))
        throw new CommandError('art round needs a phone-portrait image (aspect sets, gm-image-mock)');
      const compositeInputs = slottedStills.map((still) => {
        if (!still.ref.startsWith('file:'))
          throw new CommandError('slotted review stills must use workspace file refs');
        return { ...still, ref: resolve(ctx.cwd, still.ref.slice(5)) };
      });
      const composites = await buildComposites(compositeInputs, root);
      let slottedIndex = 0;
      parsed.data.media = parsed.data.media.flatMap((media) => {
        if (media.kind !== 'still' || !media.slot || !media.ref.startsWith('file:')) return [media];
        const input = slottedStills[slottedIndex++];
        if (!input) return [];
        const viewports: readonly ViewportId[] = input.viewport
          ? [input.viewport]
          : composites.map(({ viewport }) => viewport);
        return viewports.flatMap((viewport) => {
          const path = composites.find((composite) => composite.viewport === viewport)?.path;
          if (!path) return [];
          const still = { kind: media.kind, ref: media.ref, role: media.role };
          return [{ ...still, ref: `file:${relative(root, path)}`, viewport }];
        });
      });
    }
    parsed.data.media.sort((a, b) => {
      const order: readonly ViewportId[] = [
        'phone-portrait',
        'phone-landscape',
        'tablet-portrait',
        'tablet-landscape',
        'desktop',
      ];
      const viewportOrder = (media: (typeof parsed.data.media)[number]) =>
        media.kind === 'still' && media.viewport ? order.indexOf(media.viewport) : order.length;
      return viewportOrder(a) - viewportOrder(b);
    });
    const attachments: { index: number; bytes: Buffer; mime: string }[] = [];
    for (const [index, media] of parsed.data.media.entries()) {
      if (media.kind === 'clip' && !media.ref.startsWith('file:'))
        throw new CommandError('review clips must use a workspace file ref so their opening can be checked');
      if ((media.kind !== 'still' && media.kind !== 'clip' && media.kind !== 'audio') || !media.ref.startsWith('file:'))
        continue;
      const path = realpathSync(resolve(ctx.cwd, media.ref.slice(5)));
      const local = relative(root, path);
      if (!local || local === '..' || local.startsWith(`..${sep}`) || local.split(sep).includes('.gm'))
        throw new CommandError('review media must be inside the workspace outside .gm');
      const mime =
        media.kind === 'clip'
          ? 'video/mp4'
          : media.kind === 'audio'
            ? /\.wav$/iu.test(path)
              ? 'audio/wav'
              : /\.mp3$/iu.test(path)
                ? 'audio/mpeg'
                : /\.ogg$/iu.test(path)
                  ? 'audio/ogg'
                  : 'audio/mp4'
            : /\.png$/iu.test(path)
              ? 'image/png'
              : 'image/jpeg';
      if (
        (media.kind === 'clip' && !/\.mp4$/iu.test(path)) ||
        (media.kind === 'still' && !/\.(png|jpe?g)$/iu.test(path)) ||
        (media.kind === 'audio' && !/\.(wav|mp3|ogg|m4a)$/iu.test(path))
      )
        throw new CommandError('review media must be a PNG, JPEG, MP4, WAV, MP3, OGG, or M4A');
      const stat = statSync(path);
      if (!stat.isFile() || stat.size <= 0 || stat.size > 64 * 1024 * 1024)
        throw new CommandError('invalid review media size');
      if (media.kind === 'clip') {
        try {
          validateReviewClip(path, 'ffmpeg', flags['allow-long-clip'] === true);
        } catch (error) {
          throw new CommandError(
            `review clip failed validation: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      if (media.kind === 'audio') validateReviewAudio(path, reviewAudioType(path)!.format);
      const bytes = readFileSync(path);
      if (!bytes.length || bytes.length > 64 * 1024 * 1024) throw new CommandError('review media exceeds size limit');
      media.ref = `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
      attachments.push({ index, bytes, mime });
    }
    const slug = basename(gameDir(ctx.cwd, root));
    const previewFile = join(root, '.gm', 'context', 'preview.json');
    const scoped = existsSync(previewFile)
      ? (JSON.parse(readFileSync(previewFile, 'utf8')) as { token?: unknown })
      : null;
    if (typeof scoped?.token === 'string' && scoped.token) {
      ctx.out(await submitReviewRelay(root, slug, scoped.token, parsed.data, attachments));
      return EXIT.ok;
    }
    if (parsed.data.media.some((media) => media.kind === 'audio'))
      throw new CommandError('mock audio requires a ticket-scoped preview credential');
    if (!ctx.blobApi)
      throw new UsageError('no daemon upload configuration', 'run inside a configured worker workspace');
    for (const attachment of attachments) {
      const media = parsed.data.media[attachment.index]!;
      await putBlob(ctx, attachment.bytes, media.ref.slice(7), attachment.mime);
    }
    const secret = readFileSync(ctx.blobApi.secretFile, 'utf8').trim();
    if (!secret) throw new CommandError('daemon hook secret is empty');
    const response = await fetch(
      `${ctx.blobApi.url.replace(/\/+$/, '')}/internal/games/${encodeURIComponent(slug)}/review-rounds`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const body = await response.text();
    if (!response.ok) throw new CommandError(`review post failed (HTTP ${response.status}): ${body}`);
    ctx.out(body);
    return EXIT.ok;
  },
};
