import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

import { IMPORTED_SAVE_MAX_BYTES } from '@ogm/contracts';

const decode = promisify(gunzip);
const encode = promisify(gzip);
const marker = Buffer.from([4, 0, 0x4f, 0x47, 0x4d, 0x31]);

export function isImportedGzip(payload: Uint8Array): boolean {
  return (
    payload.byteLength >= 16 &&
    payload[0] === 0x1f &&
    payload[1] === 0x8b &&
    (payload[3]! & 4) !== 0 &&
    Buffer.from(payload.subarray(10, 16)).equals(marker)
  );
}

export async function decodeImportedGzip(payload: Uint8Array): Promise<Buffer> {
  return decode(payload, { maxOutputLength: IMPORTED_SAVE_MAX_BYTES });
}

/** Add a gzip extra field, so listing and fetching never inflate a save merely to identify it. */
export async function encodeImportedGzip(payload: Uint8Array): Promise<Buffer> {
  const compressed = await encode(payload);
  const header = Buffer.from(compressed.subarray(0, 10));
  header[3] = header[3]! | 4;
  return Buffer.concat([header, marker, compressed.subarray(10)]);
}
