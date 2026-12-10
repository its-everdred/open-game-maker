import { boot } from '@gm/sdk/core';

import { createCounterGame } from '../../../../packages/sdk/src/test/fixtures/counter-game';

/* A solo SDK game whose saved state moves with its clock: one count per simulation step. */
const fixture = createCounterGame();
const runtime = await boot(fixture.module, { hostOrigin: new URL(document.referrer).origin, build: 'test' });
runtime.onStep(() => {
  const save = runtime.instance.serialize();
  save.data.counter += 1;
  runtime.instance.restore(save);
});
Object.assign(window, { __pauseFixture: runtime });
/*
 * The counter draws nothing, so no canvas ever tells the host it drew. Report the first frame as a drawing game does,
 * or the host's first-frame watchdog calls the game stalled after 20 s and replaces its frame mid-test (#2265).
 */
window.dispatchEvent(new Event('gm-frame-ready'));
