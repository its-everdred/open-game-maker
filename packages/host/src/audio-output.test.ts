import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hostAudioOutput } from './frame.js';

// #1636: on iPhone a game frame's own Web Audio was silent while the app's sounds played, so the host plays the game's
// output on the app's AudioContext. If the port handshake or the playback breaks, iPhone games go silent again.
function fakeContext(currentTime = 10) {
  const starts: number[] = [];
  const connected: unknown[] = [];
  const destination = { name: 'app destination' };
  const context = {
    currentTime,
    createBuffer: (channels: number, length: number, sampleRate: number) => ({
      duration: length / sampleRate,
      copyToChannel: vi.fn(),
      channels,
    }),
    createBufferSource: () => ({
      buffer: null as unknown,
      connect: (node: unknown) => connected.push(node),
      start: (at: number) => starts.push(at),
    }),
  };
  return {
    context: context as unknown as AudioContext,
    destination: destination as unknown as AudioNode,
    starts,
    connected,
  };
}

function frameWithSpy() {
  const iframe = document.createElement('iframe');
  document.body.append(iframe);
  const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation(() => undefined);
  return { iframe, postMessage };
}

const chunk = (length = 2048) => ({
  sampleRate: 48_000,
  left: new Float32Array(length).fill(0.5),
  right: new Float32Array(length),
});
/* jsdom's MessageChannel never delivers, so each test drives the host's end of the channel directly. */
const channels: Array<{
  port1: { onmessage: ((event: { data: unknown }) => void) | null; close: () => void };
  port2: object;
}> = [];
class FakeChannel {
  port1 = { onmessage: null as ((event: { data: unknown }) => void) | null, close: vi.fn() };
  port2 = { postMessage: () => undefined };
  constructor() {
    channels.push(this);
  }
}
const deliver = (data: unknown) => channels.at(-1)!.port1.onmessage?.({ data });

beforeEach(() => {
  channels.length = 0;
  vi.stubGlobal('MessageChannel', FakeChannel);
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('host-owned game audio', () => {
  it('hands each loaded game document a port and plays what it streams on the app context, back to back', () => {
    const { iframe, postMessage } = frameWithSpy();
    const out = fakeContext();
    const stop = hostAudioOutput(iframe, { context: out.context, destination: out.destination });

    iframe.dispatchEvent(new Event('load'));
    expect(postMessage).toHaveBeenCalledWith({ ogmAudioOutput: 'host' }, '*', [
      expect.objectContaining({ postMessage: expect.any(Function) }),
    ]);
    deliver(chunk());
    deliver(chunk());
    expect(out.connected).toEqual([out.destination, out.destination]);
    expect(out.starts[0]).toBeGreaterThan(10);
    expect(out.starts[1]).toBeCloseTo(out.starts[0]! + 2048 / 48_000, 6);

    // A reload of the game document (Try again) gets a fresh port; after dispose nothing is posted.
    iframe.dispatchEvent(new Event('load'));
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(channels[0]!.port1.close).toHaveBeenCalled();
    stop();
    iframe.dispatchEvent(new Event('load'));
    expect(postMessage).toHaveBeenCalledTimes(2);
  });

  // Overlapping chunks add up and clip: a burst that runs too far ahead must drop, never restart under queued audio.
  it('drops a burst that would queue too far ahead instead of overlapping what is scheduled', () => {
    const { iframe } = frameWithSpy();
    const out = fakeContext();
    hostAudioOutput(iframe, { context: out.context, destination: out.destination });
    iframe.dispatchEvent(new Event('load'));
    for (let i = 0; i < 20; i++) deliver(chunk());
    const ends = out.starts.map((start) => start + 2048 / 48_000);
    for (let i = 1; i < out.starts.length; i++) expect(out.starts[i]).toBeGreaterThanOrEqual(ends[i - 1]! - 1e-9);
    expect(out.starts.at(-1)!).toBeLessThanOrEqual(10 + 0.35);
    expect(out.starts.length).toBeLessThan(20);
  });

  it('ignores anything on the port that is not a well-formed audio chunk', () => {
    const { iframe, postMessage } = frameWithSpy();
    const out = fakeContext();
    hostAudioOutput(iframe, { context: out.context, destination: out.destination });
    iframe.dispatchEvent(new Event('load'));
    expect(postMessage).toHaveBeenCalledTimes(1);

    deliver({ sampleRate: 48_000, left: [1, 2], right: [1, 2] });
    deliver({ sampleRate: 1, left: new Float32Array(4), right: new Float32Array(4) });
    deliver({ sampleRate: 48_000, left: new Float32Array(4), right: new Float32Array(3) });
    deliver('beep');
    expect(out.starts).toEqual([]);
  });
});
