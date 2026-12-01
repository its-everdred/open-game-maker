import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { cardById, loadCatalog, loadIndex } from '@ogm/asset-cards';
import { updateAssetAllowlist } from '@ogm/contracts';

import { allowlistPath, readAllowlist, withAllowlistLock, writeAllowlist } from '../../assets-allowlist.js';
import { EXIT, UsageError, type GmCommand } from '../../command.js';
import { printJson, requireAssetsRoot } from '../../context.js';
import { allowsAiGeneratedAssets } from '../../game-settings.js';

export const command: GmCommand = {
  name: 'assets allow',
  summary: 'manage the current game’s asset allowlist',
  usage: '<id...> [--remove] [--added-by <name>] [--note <text>] | --list',
  flags: {
    list: { type: 'boolean', help: 'show the allowlist' },
    remove: { type: 'boolean', help: 'remove asset ids' },
    'added-by': { type: 'string', default: 'agent', help: 'who selected the assets' },
    note: { type: 'string', help: 'optional note about the selection' },
  },
  async run(ctx, args, flags) {
    const file = allowlistPath(ctx.cwd);
    if (flags.list === true) {
      if (args.length || flags.remove === true || flags.note !== undefined) {
        throw new UsageError('--list cannot be combined with changes', 'gm assets allow --list');
      }
      for (const entry of readAllowlist(file).assets) {
        if (ctx.json) printJson(ctx, entry);
        else ctx.out(`${entry.id}  ${entry.addedBy}${entry.note ? `  ${entry.note}` : ''}`);
      }
      return EXIT.ok;
    }
    if (!args.length) throw new UsageError('no asset ids given', 'gm assets allow <id...>');
    const addedBy = typeof flags['added-by'] === 'string' ? flags['added-by'].trim() : '';
    const note = typeof flags.note === 'string' ? flags.note.trim() : undefined;
    if (!addedBy || note === '') throw new UsageError('empty attribution or note', 'gm assets allow <id...>');
    if (flags.remove === true && note !== undefined) {
      throw new UsageError('--note cannot be used with --remove', 'gm assets allow --remove <id...>');
    }
    if (flags.remove !== true) {
      const root = requireAssetsRoot(ctx);
      const index = await loadIndex(root);
      const catalog = existsSync(join(root, 'catalog.json')) ? await loadCatalog(root, index) : undefined;
      const allowAi = await allowsAiGeneratedAssets(ctx);
      for (const id of args) {
        const asset = catalog?.assets.find((item) => item.id === id && item.cardType !== 'collection');
        const card = asset ? undefined : cardById(root, index, id);
        const collection = card?.collection ? index.collections[card.collection] : undefined;
        if (
          !asset &&
          (!card ||
            card.card_type !== 'asset' ||
            card.status === 'quarantined' ||
            card.status === 'rejected' ||
            collection?.status === 'quarantined' ||
            collection?.status === 'rejected')
        ) {
          throw new UsageError(`unknown asset id ${id}`, 'gm assets search <words>');
        }
        if (!allowAi && (asset?.aiGenerated || card?.generation?.method === 'ai')) {
          throw new UsageError(`AI-generated asset ${id} is disabled for this game`, 'choose an allowed asset');
        }
      }
    }
    withAllowlistLock(file, () => {
      const next = updateAssetAllowlist(
        readAllowlist(allowlistPath(ctx.cwd)),
        flags.remove === true ? [] : args.map((id) => ({ id, addedBy, ...(note ? { note } : {}) })),
        flags.remove === true ? args : [],
      );
      writeAllowlist(file, next);
    });
    return EXIT.ok;
  },
};
