import type { BuildKind } from '@gm/sdk/core';
import { SDK_PROTOCOL, gameHelloSchema } from '@ogm/contracts/bridge';

/** The direct Vite preview supplies only the local SDK handshake. Profile runs mount the full test host. */
export function installPreviewHost(build: BuildKind): string | undefined {
  if (window.parent !== window) return;
  const origin = location.origin;
  const receive = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== origin || typeof event.data !== 'string') return;
    try {
      if (!gameHelloSchema.safeParse(JSON.parse(event.data)).success) return;
    } catch {
      return;
    }
    window.removeEventListener('message', receive);
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {};
    window.addEventListener('pagehide', () => channel.port1.close(), { once: true });
    window.postMessage(
      JSON.stringify({
        v: 1,
        id: 'preview-hello',
        t: 'hello',
        payload: { protocol: SDK_PROTOCOL, mode: 'play', capabilities: [], build, playerIndex: 0 },
      }),
      origin,
      [channel.port2],
    );
  };
  window.addEventListener('message', receive);
  return origin;
}
