import { afterEach, describe, expect, it, vi } from 'vitest';

import { chatStreamUrl, reduceMessages, subscribeChat, type StreamedChatMessage } from './stream';

function message(id: string, text: string): StreamedChatMessage {
  return {
    id,
    job_id: 'j_1',
    at: '2026-11-01T09:00:00Z',
    actor: 'agent',
    kind: 'text',
    text,
  };
}

describe('chat stream state', () => {
  afterEach(() => vi.useRealTimers());

  it('orders by id and deduplicates a resent message', () => {
    const b = message('m_b', 'second');
    const a = message('m_a', 'first');
    const reduced = [b, a, b].reduce(reduceMessages, [] as StreamedChatMessage[]);

    expect(reduced.map(({ id }) => id)).toEqual(['m_a', 'm_b']);
  });

  it('keeps private conversation messages in their stored order even when ids sort differently', () => {
    const first = { ...message('m_z', 'first'), sequence: 1 };
    const second = { ...message('m_a', 'second'), sequence: 2 };
    expect([second, first].reduce(reduceMessages, [] as StreamedChatMessage[]).map(({ text }) => text)).toEqual([
      'first',
      'second',
    ]);
  });

  it('reconciles an opening message even after slow admission', () => {
    const opening = {
      ...message('optimistic-1', 'Hello'),
      actor: 'creator' as const,
      optimistic: true,
      awaitingAdmission: true,
    };
    const stored = { ...message('m_1', 'Hello'), actor: 'creator' as const, at: '2026-11-01T09:00:30Z' };
    expect(reduceMessages([opening], stored)).toEqual([stored]);
    const skewedClock = { ...stored, at: '2026-11-01T08:59:00Z' };
    expect(reduceMessages([opening], skewedClock)).toEqual([skewedClock]);
    expect(reduceMessages([opening], { ...stored, job_id: 'j_other' })).toHaveLength(2);
    const long = { ...opening, text: 'x'.repeat(4100) };
    const truncated = { ...stored, text: 'x'.repeat(4000) };
    expect(reduceMessages([long], truncated)).toEqual([truncated]);
    const full = { ...stored, text: long.text };
    expect(reduceMessages([long], full)).toEqual([full]);
  });

  it('does not restore an opening row if its stored row arrived before admission returned', () => {
    const pending = {
      ...message('optimistic-1', 'Hello'),
      job_id: 'pending:1',
      actor: 'creator' as const,
      optimistic: true,
      awaitingAdmission: true,
    };
    const stored = { ...message('m_1', 'Hello'), actor: 'creator' as const };
    const beforeRetarget = reduceMessages([pending], stored);
    expect(reduceMessages(beforeRetarget, { ...pending, job_id: 'j_1' })).toEqual([stored]);
  });

  it('reconnects from the last received SSE sequence', () => {
    vi.useFakeTimers();
    const sources: FakeEventSource[] = [];
    const makeEventSource = vi.fn((url: string) => {
      const source = new FakeEventSource(url);
      sources.push(source);
      return source as unknown as EventSource;
    });
    const stop = subscribeChat('j_1', 0, vi.fn(), makeEventSource);

    sources[0].message(message('m_a', 'first'), '3');
    sources[0].messageRaw('{', '9');
    sources[0].onerror?.(new Event('error'));
    vi.advanceTimersByTime(1_000);

    sources[1].onerror?.(new Event('error'));
    vi.advanceTimersByTime(1_999);

    expect(makeEventSource).toHaveBeenNthCalledWith(1, chatStreamUrl('j_1', 0));
    expect(makeEventSource).toHaveBeenNthCalledWith(2, chatStreamUrl('j_1', 3));
    expect(makeEventSource).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(makeEventSource).toHaveBeenNthCalledWith(3, chatStreamUrl('j_1', 3));
    stop();
  });
});

class FakeEventSource {
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readonly close = vi.fn();
  private listener?: (event: Event) => void;

  constructor(readonly url: string) {}

  addEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
    this.listener = typeof listener === 'function' ? listener : (event) => listener.handleEvent(event);
  }

  message(value: StreamedChatMessage, lastEventId: string) {
    this.listener?.(new MessageEvent('message', { data: JSON.stringify(value), lastEventId }));
  }

  messageRaw(data: string, lastEventId: string) {
    this.listener?.(new MessageEvent('message', { data, lastEventId }));
  }
}
