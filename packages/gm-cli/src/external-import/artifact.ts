import { createHash } from 'node:crypto';
import { closeSync, lstatSync, openSync, readSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { CommandError } from '../command.js';

// Every path component is checked, so an artifact cannot follow a symlink out of the checkout.
export function artifactDigest(checkout: string, artifact: string): string {
  let path = checkout;
  for (const part of artifact.split('/')) {
    path = join(path, part);
    if (lstatSync(path).isSymbolicLink()) throw new CommandError('artifact contains a symlink');
  }
  const hash = createHash('sha256');
  let files = 0;
  const buffer = Buffer.allocUnsafe(64 * 1024);
  const visit = (absolute: string, relative: string) => {
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new CommandError('artifact contains a symlink');
    if (stat.isDirectory()) {
      for (const name of readdirSync(absolute).sort())
        visit(join(absolute, name), relative ? `${relative}/${name}` : name);
      return;
    }
    if (!stat.isFile()) throw new CommandError('artifact contains a non-file entry');
    files += 1;
    const name = Buffer.from(relative || '.', 'utf8');
    hash.update(`${name.length}:`);
    hash.update(name);
    hash.update(`:${stat.size}:`);
    const fd = openSync(absolute, 'r');
    try {
      let read: number;
      while ((read = readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, read));
    } finally {
      closeSync(fd);
    }
  };
  visit(path, '');
  if (!files) throw new CommandError('artifact contains no files');
  return hash.digest('hex');
}
