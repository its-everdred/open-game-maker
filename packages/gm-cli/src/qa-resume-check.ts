export type ResumeSample = {
  viewport: string;
  backgroundMs: number;
  elapsedMs: number | null;
  serviceWorkerControlled?: boolean;
  resources?: { kind: string; durationMs: number }[];
  requests?: { kind: string; state: 'pending' | 'finished' | 'failed'; durationMs: number }[];
  imagesPending?: number;
  imageDecodeMs?: (number | null)[];
  selection?: { cellPresent: boolean; spotlightPresent: boolean; spotlightHeight: number | null } | null;
  evidenceErrors?: string[];
  controlInconclusive?: boolean;
};

export class BrowserStoppedError extends Error {
  constructor() {
    super('Browser stopped responding');
  }
}

/** Run the control inside the requested background interval, then wait out any remaining time. */
export async function waitForBackground(
  wait: (ms: number) => Promise<void>,
  control: () => Promise<void>,
  backgroundMs: number,
  now = () => performance.now(),
): Promise<number> {
  const start = now();
  await wait(Math.max(0, backgroundMs - 8_000));
  await control();
  const remaining = backgroundMs - (now() - start);
  if (remaining > 0) await wait(remaining);
  return Math.round(now() - start);
}

export async function boundedResume<T>(operation: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new BrowserStoppedError()), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function resumeFailures(samples: ResumeSample[]): string[] {
  return samples.flatMap(({ viewport, backgroundMs, elapsedMs, controlInconclusive }) =>
    !controlInconclusive && (elapsedMs === null || elapsedMs >= 1_000)
      ? [`${viewport}: selected game did not return within 1 s after ${backgroundMs / 1000} s`]
      : [],
  );
}
