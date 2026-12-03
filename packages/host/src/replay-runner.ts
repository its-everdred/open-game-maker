import type { ActionFrame } from '@ogm/contracts';

import { parseReplay, replayFingerprint, type ReplayRecord } from './replay.js';

const TICK_MS = 1000 / 60;

export type ReplayRunnerHooks = {
  setSeed(seed: number, state?: { seed: number; state: number }): Promise<void>;
  restore(state: unknown, tick?: number): Promise<void>;
  renderAt(ms: number): Promise<void>;
  inject(frame: ActionFrame): Promise<void>;
  text(): Promise<{ tick: number; state: unknown } | null>;
};

export type ReplayRunnerResult = {
  matched: number;
  checked: number;
  mismatch?: { tick: number; expected: string; actual: string };
};

/** Replay from the first keyframe and compare every later keyframe fingerprint. */
export async function replaySession(record: ReplayRecord, hooks: ReplayRunnerHooks): Promise<ReplayRunnerResult> {
  const replay = parseReplay(record);
  if (!replay.meta.replayable) throw new Error('replay is marked non-replayable');
  const [first, ...rest] = replay.keyframes;
  if (!first) throw new Error('replay has no state keyframes');
  await hooks.restore(first.state, first.tick);
  await hooks.setSeed(replay.meta.seed, first.rngState);
  let tick = first.tick;
  const initialActual = replayFingerprint((await hooks.text())?.state);
  if (initialActual !== first.fingerprint)
    return {
      matched: 0,
      checked: 1,
      mismatch: { tick: first.tick, expected: first.fingerprint, actual: initialActual },
    };
  let matched = 1;
  let inputIndex = 0;
  const inputs = replay.inputs.filter((entry) => entry.tick > first.tick).sort((a, b) => a.tick - b.tick);

  const replayInputsThrough = async (lastTick: number) => {
    while (inputIndex < inputs.length && inputs[inputIndex]!.tick <= lastTick) {
      const inputTick = inputs[inputIndex]!.tick;
      if (inputTick > tick + 1) {
        await hooks.renderAt((inputTick - 1) * TICK_MS);
        tick = inputTick - 1;
      }
      while (inputIndex < inputs.length && inputs[inputIndex]!.tick === inputTick)
        await hooks.inject(inputs[inputIndex++]!.frame);
      await hooks.renderAt(inputTick * TICK_MS);
      tick = inputTick;
    }
  };

  for (const keyframe of rest) {
    await replayInputsThrough(keyframe.tick);
    if (keyframe.tick > tick) await hooks.renderAt(keyframe.tick * TICK_MS);
    tick = Math.max(tick, keyframe.tick);
    const actual = replayFingerprint((await hooks.text())?.state);
    if (actual !== keyframe.fingerprint)
      return {
        matched,
        checked: matched + 1,
        mismatch: { tick: keyframe.tick, expected: keyframe.fingerprint, actual },
      };
    matched += 1;
  }
  await replayInputsThrough(Number.MAX_SAFE_INTEGER);
  return { matched, checked: matched };
}
