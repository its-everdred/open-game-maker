import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const WAVEFORM_BUCKETS = 200;
export function isWaveformPeaks(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    (value.length === 0 || value.length === WAVEFORM_BUCKETS) &&
    value.every((peak) => typeof peak === 'number' && Number.isFinite(peak) && peak >= 0 && peak <= 1)
  );
}
const SAMPLE_RATE = 8000;
const MAX_SECONDS = 300;
const MAX_BYTES = 128 * 1024 * 1024;

/** Downsampled stereo PCM is bounded before it enters memory, then reduced across both channels. */
export async function generateWaveform(path: string): Promise<number[]> {
  const info = await stat(path);
  if (info.size > MAX_BYTES) return [];
  const { stdout: durationText } = await run(
    'ffprobe',
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'file,pipe',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      path,
    ],
    { timeout: 10_000, maxBuffer: 4096 },
  );
  const duration = Number(durationText.trim());
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SECONDS) return [];
  const { stdout } = await run(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-protocol_whitelist',
      'file,pipe',
      '-i',
      path,
      '-vn',
      '-ac',
      '2',
      '-ar',
      String(SAMPLE_RATE),
      '-f',
      'f32le',
      'pipe:1',
    ],
    { encoding: 'buffer', timeout: 30_000, maxBuffer: (MAX_SECONDS + 1) * SAMPLE_RATE * 8 },
  );
  const frames = Math.floor(stdout.length / 8);
  if (!frames) return [];
  const peaks = Array<number>(WAVEFORM_BUCKETS).fill(0);
  for (let frame = 0; frame < frames; frame++) {
    const bucket = Math.min(WAVEFORM_BUCKETS - 1, Math.floor((frame * WAVEFORM_BUCKETS) / frames));
    for (let channel = 0; channel < 2; channel++) {
      const value = stdout.readFloatLE(frame * 8 + channel * 4);
      if (Number.isFinite(value)) peaks[bucket] = Math.max(peaks[bucket]!, Math.min(1, Math.abs(value)));
    }
  }
  return peaks.map((value) => Math.round(value * 1000) / 1000);
}
