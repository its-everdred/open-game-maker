import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { checkDescription } from '@ogm/contracts/game-source';
import { HttpError } from '../app/errors.js';
import { registeredSlug } from './register.js';

/** Validate source metadata when the registered checkout is local to the API. */
export function validateRegistrationDescription(checkout: string, repoPath: string): 'checked' | 'unchecked' {
  registeredSlug(repoPath);
  const game = join(checkout, repoPath);
  if (!['gm.manifest.json', 'src/manifest.ts', 'src/game.ts'].some((path) => existsSync(join(game, path))))
    return 'unchecked';
  let errors: string[];
  try {
    errors = checkDescription(game);
  } catch {
    throw new HttpError(422, 'manifest_invalid');
  }
  if (errors.length) throw new HttpError(422, 'manifest_invalid');
  return 'checked';
}
