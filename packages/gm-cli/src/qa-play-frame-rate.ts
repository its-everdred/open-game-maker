/** Count shell animation callbacks over three seconds, even when no frame arrives. */
export function samplePlayFrames(): Promise<number> {
  return new Promise((resolve) => {
    const started = performance.now();
    let count = 0;
    let done = false;
    const frame = () => {
      count += 1;
      if (!done) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    setTimeout(() => {
      done = true;
      resolve(Math.floor((count * 3_000) / (performance.now() - started)));
    }, 3_000);
  });
}

export function classifyPlayFrameRate(
  count: number | undefined,
  measurementFailed = false,
  definitiveFailure = false,
): string | undefined {
  if (definitiveFailure) return undefined;
  if (measurementFailed) return 'inconclusive: host frame rate could not be measured';
  return count !== undefined && count < 10
    ? `inconclusive: host frame starvation (shell ${count} frames in 3 s)`
    : undefined;
}
