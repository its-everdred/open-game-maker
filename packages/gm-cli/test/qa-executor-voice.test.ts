import { expect, it } from 'vitest';
import {
  executorRoundTrip,
  executorVoiceStepsPassed,
  hasExecutorDelivery,
  hasExecutorHandshake,
} from '../src/qa-executor-voice.js';

it('requires text support on the listening frame in the Executor voice handshake', () => {
  const listening = { v: 1, type: 'state', state: 'listening' };
  const connecting = { ...listening, state: 'connecting', capabilities: { text: true } };
  const withoutText = { ...listening, capabilities: { text: false } };
  const ready = { ...listening, capabilities: { text: true } };
  expect(hasExecutorHandshake([listening, connecting, withoutText].map((frame) => JSON.stringify(frame)))).toBe(false);
  expect(hasExecutorHandshake(['bad json', JSON.stringify(ready)])).toBe(true);
});

it('requires the voice receipt to identify the Executor journal turn', () => {
  expect(hasExecutorDelivery(['bad json', JSON.stringify({ type: 'delivery', status: 'delivered' })])).toBe(false);
  expect(hasExecutorDelivery([JSON.stringify({ type: 'delivery', status: 'queued', request_id: 15 })])).toBe(true);
  expect(
    hasExecutorDelivery([JSON.stringify({ type: 'delivery', status: 'queued', turn_marker: 'abc0123456789def' })]),
  ).toBe(true);
});

it('requires all three Executor checks in order', () => {
  const all = [
    { name: 'executor-text', ok: true },
    { name: 'executor-dictation', ok: true },
    { name: 'executor-two-way', ok: true },
  ] as const;
  expect(executorVoiceStepsPassed(all)).toBe(true);
  expect(executorVoiceStepsPassed(all.slice(0, 2))).toBe(false);
  expect(executorVoiceStepsPassed([all[0], all[0], all[2]])).toBe(false);
  expect(executorVoiceStepsPassed([all[0], { ...all[1], ok: false }, all[2]])).toBe(false);
});

it('requires the spoken turn and the actual Executor reply in both thread and voice', () => {
  const final = ['Hello. Can you hear me?'];
  const creator = ['Hello, can you hear me?'];
  const replies = ['Build is ready. Play it now.'];
  const spoken = ['Build is ready.', 'Play it now.'];
  expect(executorRoundTrip(final, creator, replies, spoken)).toBe(true);
  expect(executorRoundTrip(['Can you hear me?'], ['Can you hear me?'], replies, spoken)).toBe(false);
  expect(executorRoundTrip(final, [], replies, spoken)).toBe(false);
  expect(executorRoundTrip(final, creator, ['A different reply'], spoken)).toBe(false);
  expect(executorRoundTrip(final, creator, replies, ['Build is ready.'])).toBe(false);
});
