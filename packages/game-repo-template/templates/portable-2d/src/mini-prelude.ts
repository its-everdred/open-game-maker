import { installMiniRealm } from '@gm/sdk/mini';

// GM Verify inserts this before the HTML. Install after parsing and before its deferred game module.
function install() {
  const canvas = document.querySelector<HTMLCanvasElement>('#board');
  if (!canvas) throw new Error('Mini preview is missing its Canvas2D surface');
  Reflect.set(globalThis, 'ogm', installMiniRealm(canvas));
}

if (document.readyState === 'loading') document.addEventListener('readystatechange', install, { once: true });
else install();
