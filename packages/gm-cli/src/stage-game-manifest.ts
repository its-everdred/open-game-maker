import { constants, copyFileSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';

/** Keep source manifest fields while carrying the SDK's build-derived gallery declaration. */
export function stageGameManifest(source: string, target: string): void {
  if (!lstatSync(source).isFile()) throw new Error('manifest must be a regular file');
  let targetExists = true;
  try {
    if (!lstatSync(target).isFile()) throw new Error('manifest must be a regular file');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    targetExists = false;
  }
  if (!targetExists) {
    copyFileSync(source, target, constants.COPYFILE_EXCL);
    return;
  }
  const sourceValue: unknown = JSON.parse(readFileSync(source, 'utf8'));
  const builtValue: unknown = JSON.parse(readFileSync(target, 'utf8'));
  if (
    !sourceValue ||
    typeof sourceValue !== 'object' ||
    Array.isArray(sourceValue) ||
    !builtValue ||
    typeof builtValue !== 'object' ||
    Array.isArray(builtValue)
  ) {
    throw new Error('manifest must be a JSON object');
  }
  const staged = { ...sourceValue } as Record<string, unknown>;
  delete staged.uiLibrary;
  const built = builtValue as Record<string, unknown>;
  if (typeof built.uiLibrary === 'string') staged.uiLibrary = built.uiLibrary;
  writeFileSync(target, `${JSON.stringify(staged, null, 2)}\n`);
}
