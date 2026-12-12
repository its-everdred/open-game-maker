import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { replayFingerprint } from '../../host/src/replay.js';

const fingerprintSource = readFileSync(new URL('../js/fingerprint.js', import.meta.url), 'utf8');
const corpusSource = readFileSync(new URL('./fixtures/fingerprint-corpus.js', import.meta.url), 'utf8');
const context = {} as { __ogmFingerprint: (state: unknown) => string; fingerprintCorpus: [string, unknown][] };
runInNewContext(fingerprintSource, context, { filename: 'fingerprint.js' });
runInNewContext(corpusSource, context, { filename: 'fingerprint-corpus.js' });

const goldenSchema = z.object({ state: z.unknown(), fingerprint: z.string().regex(/^[0-9a-f]{64}$/u) });
const expectedDir = new URL('./expected/', import.meta.url);
const goldens = readdirSync(expectedDir).filter((name) => name.endsWith('.json'));

describe('handheld replay fingerprints', () => {
  it.each(context.fingerprintCorpus)('matches the host for %s', (_label, state) => {
    expect(context.__ogmFingerprint(state)).toBe(replayFingerprint(state));
  });

  it.each(goldens)('matches the frozen fingerprint for %s', (name) => {
    const { state, fingerprint } = goldenSchema.parse(JSON.parse(readFileSync(new URL(name, expectedDir), 'utf8')));
    expect(context.__ogmFingerprint(state)).toBe(fingerprint);
    expect(replayFingerprint(state)).toBe(fingerprint);
  });
});
