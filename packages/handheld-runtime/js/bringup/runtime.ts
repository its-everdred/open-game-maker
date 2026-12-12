export interface BringupMetrics {
  workUnits: number;
  memAvailableKb: number | null;
  clockMHz: number | null;
  presenter: 'none' | 'fbdev' | 'sdl2';
  width: number;
  height: number;
  scale: number;
  rotate180: boolean;
  firstFrameMs: number | null;
  audioSink: string;
}

interface BringupRuntime {
  canvas: { getContext(kind: '2d'): CanvasRenderingContext2D; width: number; height: number };
  loadImage(path: string): Promise<CanvasImageSource>;
  fs: {
    readText(path: string): string | null;
    writeAtomic(path: string, data: string): void;
  };
  input: { drain(): Int32Array };
  sys: {
    env(name: string): string | null;
    nowMs(): number;
    lid(): number;
    bringupMetrics(): BringupMetrics;
    bringupTone(): boolean;
    exit(code: number): void;
  };
}

export const runtime = (globalThis as unknown as { ogm: BringupRuntime }).ogm;
export const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
