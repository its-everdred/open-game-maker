import { expect, it } from 'vitest';
import { executorRoundTrip, executorVoiceStepsPassed, hasExecutorVoiceCapability } from '../src/qa-executor-voice.js';

it('requires the Executor voice handshake to advertise text capability while listening', () => {
  expect(hasExecutorVoiceCapability(['bad json', JSON.stringify({ type: 'state', state: 'listening' })])).toBe(false);
  expect(
    hasExecutorVoiceCapability([JSON.stringify({ type: 'state', state: 'listening', capabilities: { text: true } })]),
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
  const tally = {
    states: ['listening'],
    finalTranscripts: ['Hello there'],
    agentText: ['Build is ready.'],
    agentAudioFrames: 1,
    agentAudioBytes: 10,
    errors: [],
  };
  expect(executorRoundTrip(tally, ['Hello there'], ['Build is ready.'])).toBe(true);
  expect(executorRoundTrip(tally, [], ['Build is ready.'])).toBe(false);
  expect(executorRoundTrip(tally, ['Hello there'], ['A different reply'])).toBe(false);
  expect(executorRoundTrip({ ...tally, agentAudioFrames: 0 }, ['Hello there'], ['Build is ready.'])).toBe(false);
});
