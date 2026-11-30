import { expect, test } from '@playwright/test';

import { checkAudioMirror, ENGINES } from './check.js';

/* CI installs Chromium only; `tsx test/audio-mirror/check.ts` also runs WebKit. */
test('a game frame held suspended plays through the app context after one tap on the app', async () => {
  test.setTimeout(120_000);
  const results = await checkAudioMirror(ENGINES.filter(([name]) => name === 'chromium'));
  expect(results.map(({ name }) => name)).toEqual(['chromium graph', 'chromium sdk']);
  for (const entry of results) expect(entry, JSON.stringify(entry.result)).toMatchObject({ pass: true });
});
