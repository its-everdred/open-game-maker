import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptAssetFrameChannel, bindAssetFrame } from './asset-frame.js';

class FakePort {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  start = vi.fn();
  close = vi.fn();
  receive(data: unknown, ports: MessagePort[] = []) {
    this.onmessage?.({ data, ports } as unknown as MessageEvent);
  }
}

function fixture() {
  const frame = new EventTarget() as HTMLIFrameElement;
  const sandbox = new Set(['allow-scripts']);
  const child = { postMessage: vi.fn() };
  Object.defineProperties(frame, {
    sandbox: { value: { contains: (value: string) => sandbox.has(value) } },
    contentWindow: { value: child },
    hasAttribute: { value: () => false },
  });
  const port1 = new FakePort();
  const port2 = new FakePort();
  const channel = { port1, port2 } as unknown as MessageChannel;
  const stop = vi.fn();
  const startBroker = vi.fn(() => stop);
  const bind = () => bindAssetFrame(frame, 'game', 'build', { createChannel: () => channel, startBroker });
  return { frame, child, sandbox, port1, port2, startBroker, stop, bind };
}

afterEach(() => vi.useRealTimers());

describe('frame asset channel ownership', () => {
  it('passes trusted progress reporting to the broker after authentication', () => {
    const f = fixture();
    const onProgress = vi.fn();
    const binding = bindAssetFrame(f.frame, 'game', 'build', {
      createChannel: () => ({ port1: f.port1, port2: f.port2 }) as unknown as MessageChannel,
      startBroker: f.startBroker,
      onProgress,
    });
    f.frame.dispatchEvent(new Event('load'));
    binding.arm();
    f.frame.dispatchEvent(new Event('load'));
    f.port1.receive({ type: 'ogm.asset.ready', proof: binding.proof });
    expect(f.startBroker).toHaveBeenCalledWith(f.port1, 'game', 'build', { onProgress });
    binding.dispose();
  });
  it('starts the broker only after the private proof and stops on the next load', () => {
    const f = fixture();
    const binding = f.bind();
    f.frame.dispatchEvent(new Event('load'));
    expect(f.child.postMessage).not.toHaveBeenCalled();
    binding.arm();
    f.frame.dispatchEvent(new Event('load'));
    expect(f.child.postMessage).toHaveBeenCalledWith({ type: 'ogm.asset.init' }, '*', [f.port2]);
    expect(f.startBroker).not.toHaveBeenCalled();
    f.port1.receive({ type: 'ogm.asset.ready', proof: binding.proof });
    expect(f.startBroker).toHaveBeenCalledOnce();
    expect(f.startBroker).toHaveBeenCalledWith(f.port1, 'game', 'build');
    f.port1.receive({ type: 'ogm.asset.ready', proof: binding.proof });
    expect(f.startBroker).toHaveBeenCalledOnce();
    f.frame.dispatchEvent(new Event('load'));
    binding.dispose();
    expect(f.stop).toHaveBeenCalledOnce();
    expect(f.port1.close).toHaveBeenCalledOnce();
    expect(f.port2.close).toHaveBeenCalledOnce();
  });

  it('retires invalid, late, timed out or navigated handshakes without starting the broker', () => {
    vi.useFakeTimers();
    const bad = fixture();
    const badBinding = bad.bind();
    bad.frame.dispatchEvent(new Event('load'));
    badBinding.arm();
    bad.frame.dispatchEvent(new Event('load'));
    bad.port1.receive({ type: 'ogm.asset.ready', proof: 'wrong' });
    bad.port1.receive({ type: 'ogm.asset.ready', proof: badBinding.proof });
    expect(bad.startBroker).not.toHaveBeenCalled();
    expect(bad.port1.close).toHaveBeenCalledOnce();

    const timeout = fixture();
    const timeoutBinding = timeout.bind();
    timeout.frame.dispatchEvent(new Event('load'));
    timeoutBinding.arm();
    timeout.frame.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(10_000);
    timeout.port1.receive({ type: 'ogm.asset.ready', proof: timeoutBinding.proof });
    expect(timeout.startBroker).not.toHaveBeenCalled();

    const navigation = fixture();
    const navigationBinding = navigation.bind();
    navigation.frame.dispatchEvent(new Event('load'));
    navigationBinding.arm();
    navigation.frame.dispatchEvent(new Event('load'));
    navigation.frame.dispatchEvent(new Event('load'));
    navigation.port1.receive({ type: 'ogm.asset.ready', proof: navigationBinding.proof });
    expect(navigation.startBroker).not.toHaveBeenCalled();
  });

  it('requires the opaque sandbox before binding and again when loading', () => {
    const f = fixture();
    f.sandbox.add('allow-same-origin');
    expect(f.bind).toThrow('opaque sandbox');
    f.sandbox.delete('allow-same-origin');
    const binding = f.bind();
    expect(() => binding.arm()).toThrow('not ready');
    f.frame.dispatchEvent(new Event('load'));
    binding.arm();
    f.sandbox.add('allow-same-origin');
    f.frame.dispatchEvent(new Event('load'));
    expect(f.child.postMessage).not.toHaveBeenCalled();
  });

  it('requires a fresh frame and resolves readiness false if disposed before the blank load', async () => {
    const connected = fixture();
    Object.defineProperty(connected.frame, 'isConnected', { value: true });
    expect(() => connected.bind()).toThrow('fresh and unnavigated');
    const fresh = fixture();
    const binding = fresh.bind();
    binding.dispose();
    expect(await binding.ready).toBe(false);
    expect(fresh.child.postMessage).not.toHaveBeenCalled();
  });

  it('ignores forged messages and accepts only one trusted parent initialization', async () => {
    const parent = {};
    const target = new EventTarget() as Window;
    Object.defineProperty(target, 'parent', { value: parent });
    const proof = 'a'.repeat(32);
    const f = acceptAssetFrameChannel(proof, 'https://app.example', {
      localWindow: target,
      isTrusted: (event) => (event as MessageEvent & { trustedTestEvent?: boolean }).trustedTestEvent === true,
    });
    const candidate = new FakePort();
    const emit = (overrides: Record<string, unknown> = {}) => {
      const event = new Event('message');
      Object.assign(event, {
        source: parent,
        origin: 'https://app.example',
        data: { type: 'ogm.asset.init' },
        ports: [candidate],
        trustedTestEvent: true,
        ...overrides,
      });
      target.dispatchEvent(event);
    };
    emit({ trustedTestEvent: false });
    emit({ source: {} });
    emit({ origin: 'https://attacker.example' });
    emit({ ports: [] });
    emit({ ports: [candidate, new FakePort()] });
    expect(candidate.postMessage).not.toHaveBeenCalled();
    emit();
    expect(await f.port).toBe(candidate);
    expect(candidate.postMessage).toHaveBeenCalledWith({ type: 'ogm.asset.ready', proof });
    emit();
    expect(candidate.postMessage).toHaveBeenCalledOnce();
    f.dispose();
    expect(candidate.close).toHaveBeenCalledOnce();
  });

  it('rejects a disposed or timed out child and rejects invalid origin and proof', async () => {
    vi.useFakeTimers();
    const target = new EventTarget() as Window;
    Object.defineProperty(target, 'parent', { value: {} });
    expect(() => acceptAssetFrameChannel('bad', 'https://app.example', { localWindow: target })).toThrow();
    expect(() =>
      acceptAssetFrameChannel('a'.repeat(32), 'https://app.example/path', { localWindow: target }),
    ).toThrow();
    const pending = acceptAssetFrameChannel('a'.repeat(32), 'https://app.example', { localWindow: target });
    const rejection = expect(pending.port).rejects.toThrow('closed');
    vi.advanceTimersByTime(10_000);
    await rejection;
    pending.dispose();
  });
});
