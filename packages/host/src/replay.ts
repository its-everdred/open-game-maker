import { z } from 'zod';

import { actionFrameSchema, type ActionFrame } from '@ogm/contracts/input';
import type { Viewport } from '@ogm/contracts/game';

/** Versioned, portable record of inputs and observable events for one hosted session. */
const recordedInputSchema = z
  .strictObject({ tick: z.number().int().nonnegative(), frame: actionFrameSchema })
  .refine(({ tick, frame }) => tick === frame.tick, 'recorded input tick must match its action frame');

export const replaySchema = z
  .strictObject({
    version: z.literal(1),
    meta: z.strictObject({
      game: z.string().min(1).max(64),
      buildId: z.string().min(1).max(200),
      seed: z.number().int().min(0).max(0xffff_ffff),
      mode: z.string().min(1).max(64),
      device: z.strictObject({
        w: z.number().int().nonnegative(),
        h: z.number().int().nonnegative(),
        dpr: z.number().positive(),
      }),
      replayable: z.boolean(),
    }),
    inputs: z.array(recordedInputSchema).max(100_000),
    keyframes: z
      .array(
        z.strictObject({
          tick: z.number().int().nonnegative(),
          state: z.unknown(),
          rngState: z
            .strictObject({ seed: z.number().int().min(0).max(0xffff_ffff), state: z.number().int() })
            .optional(),
          fingerprint: z.string().regex(/^[0-9a-f]{64}$/u),
        }),
      )
      .max(10_000),
    events: z
      .array(
        z.strictObject({ tick: z.number().int().nonnegative(), kind: z.string().min(1).max(80), payload: z.unknown() }),
      )
      .max(10_000),
  })
  .superRefine((replay, context) => {
    if (replay.meta.replayable && replay.keyframes.length === 0)
      context.addIssue({
        code: 'custom',
        path: ['keyframes'],
        message: 'replayable sessions require a state keyframe',
      });
    if (replay.keyframes.some((keyframe, index) => index > 0 && keyframe.tick < replay.keyframes[index - 1]!.tick))
      context.addIssue({ code: 'custom', path: ['keyframes'], message: 'keyframes must be ordered by tick' });
  });

export type ReplayRecord = z.infer<typeof replaySchema>;
export type ReplayMeta = ReplayRecord['meta'];

export function replayFingerprint(state: unknown): string {
  const input = canonical(state);
  const words = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    for (let lane = 0; lane < words.length; lane += 1) {
      words[lane] = Math.imul(words[lane]! ^ (code + lane * 0x9e37), 0x01000193 + lane * 2) >>> 0;
      words[lane] = (words[lane]! ^ (words[lane]! >>> 13)) >>> 0;
    }
  }
  return words.map((word) => word.toString(16).padStart(8, '0')).join('');
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'undefined';
}

/** In-memory bounded recorder; callers choose when to request state keyframes from the game. */
export class ReplayRecorder {
  private readonly inputs: ReplayRecord['inputs'] = [];
  private readonly keyframes: ReplayRecord['keyframes'] = [];
  private readonly events: ReplayRecord['events'] = [];
  private size: { w: number; h: number; dpr: number };
  private currentTick = 0;
  private deterministic: boolean;

  constructor(
    private readonly meta: ReplayMeta,
    viewport: Pick<Viewport, 'w' | 'h' | 'dpr'>,
    private readonly maxEntries = 10_000,
  ) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1 || maxEntries > 100_000)
      throw new RangeError('replay maxEntries must be an integer from 1 to 100000');
    this.size = { w: viewport.w, h: viewport.h, dpr: viewport.dpr };
    this.deterministic = meta.replayable;
  }

  declareDeterministic(): void {
    this.deterministic = true;
  }

  get latestTick(): number {
    return this.currentTick;
  }

  resize(viewport: Pick<Viewport, 'w' | 'h' | 'dpr'>): void {
    this.size = { w: viewport.w, h: viewport.h, dpr: viewport.dpr };
  }

  input(frame: ActionFrame): void {
    this.currentTick = Math.max(this.currentTick, frame.tick);
    this.push(this.inputs, { tick: frame.tick, frame: structuredClone(frame) });
  }

  event(tick: number, kind: string, payload: unknown): void {
    this.currentTick = Math.max(this.currentTick, tick);
    this.push(this.events, { tick, kind, payload: structuredClone(payload) }, 10_000);
  }

  keyframe(tick: number, state: unknown, rngState?: { seed: number; state: number }): void {
    const latest = this.keyframes.at(-1);
    if (latest && tick < latest.tick) return;
    this.currentTick = Math.max(this.currentTick, tick);
    this.push(
      this.keyframes,
      {
        tick,
        state: structuredClone(state),
        ...(rngState ? { rngState: structuredClone(rngState) } : {}),
        fingerprint: replayFingerprint(state),
      },
      10_000,
    );
  }

  capture(): ReplayRecord {
    return replaySchema.parse({
      version: 1,
      meta: { ...this.meta, device: this.size, replayable: this.deterministic && this.keyframes.length > 0 },
      inputs: this.inputs,
      keyframes: this.keyframes,
      events: this.events,
    });
  }

  private push<T>(entries: T[], entry: T, limit = this.maxEntries): void {
    entries.push(entry);
    if (entries.length > limit) entries.shift();
  }
}

export function parseReplay(value: unknown): ReplayRecord {
  return replaySchema.parse(value);
}
