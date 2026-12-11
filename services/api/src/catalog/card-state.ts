import { join } from 'node:path';
import { cardFiles, INDEX_PATH } from '@ogm/asset-cards';

import { scanCardMetadata } from './card-scan.js';

async function scanCardState(root: string, includeIndex: boolean, fingerprint: boolean) {
  const indexPath = join(root, INDEX_PATH);
  const files = [...(includeIndex || fingerprint ? [indexPath] : []), ...(await cardFiles(root))];
  return scanCardMetadata({ root, indexPath, files, includeIndex, state: true, fingerprint });
}

export async function cardState(root: string, includeIndex = true): Promise<string> {
  return (await scanCardState(root, includeIndex, false)).state!;
}

/** Capture card inputs and the index fingerprint in one metadata pass. */
export async function cardIndexSnapshot(root: string) {
  const result = await scanCardState(root, false, true);
  return { state: result.state!, fingerprint: result.fingerprint!, stamp: result.stamp };
}
