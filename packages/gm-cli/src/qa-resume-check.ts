export type ResumeSample = {
  viewport: string;
  backgroundMs: number;
  elapsedMs: number | null;
  serviceWorkerControlled?: boolean;
  resources?: { kind: string; durationMs: number }[];
  requests?: { kind: string; state: 'pending' | 'finished' | 'failed'; durationMs: number }[];
  imagesPending?: number;
  imageDecodeMs?: (number | null)[];
};

export async function boundedResume<T>(operation: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Browser stopped responding')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function resumeFailures(samples: ResumeSample[]): string[] {
  return samples.flatMap(({ viewport, backgroundMs, elapsedMs }) =>
    elapsedMs === null || elapsedMs >= 1_000
      ? [`${viewport}: selected game did not return within 1 s after ${backgroundMs / 1000} s`]
      : [],
  );
}
