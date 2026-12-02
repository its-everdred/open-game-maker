import { holdRecordingSession } from './session.js';

const TARGET_RATE = 16_000;

export interface CaptureHandle {
  context: AudioContext;
  setMuted(muted: boolean): void;
  stop(): void;
}

export function resamplePcm16(samples: Float32Array, sourceRate: number, targetRate = TARGET_RATE): Int16Array {
  if (samples.length === 0) return new Int16Array();
  const outputLength = Math.max(1, Math.round((samples.length * targetRate) / sourceRate));
  const output = new Int16Array(outputLength);

  for (let index = 0; index < outputLength; index += 1) {
    const position = (index * sourceRate) / targetRate;
    const left = Math.floor(position);
    const right = Math.min(left + 1, samples.length - 1);
    const interpolated = samples[left]! + (samples[right]! - samples[left]!) * (position - left);
    const bounded = Math.max(-1, Math.min(1, interpolated));
    output[index] = bounded < 0 ? Math.round(bounded * 32_768) : Math.round(bounded * 32_767);
  }

  return output;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function startCapture(
  onChunk: (dataBase64: string) => void,
  onLevel?: (level: number) => void,
  preparedContext?: AudioContext,
  onFailure?: () => void,
): Promise<CaptureHandle> {
  const releaseSession = holdRecordingSession();
  let streamReady: Promise<MediaStream>;
  try {
    streamReady = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
  } catch (error) {
    if (preparedContext) void preparedContext.close();
    releaseSession();
    throw error;
  }
  let context: AudioContext;
  try {
    context = preparedContext ?? new AudioContext();
  } catch (error) {
    void streamReady.then(
      (stream) => stream.getTracks().forEach((track) => track.stop()),
      () => {},
    );
    releaseSession();
    throw error;
  }
  // Safari requires resume to be called in the activating gesture, before awaiting permission.
  let resumed: Promise<void>;
  try {
    resumed = context.resume();
  } catch (error) {
    void streamReady.then(
      (stream) => stream.getTracks().forEach((track) => track.stop()),
      () => {},
    );
    void context.close();
    releaseSession();
    throw error;
  }
  void resumed.catch(() => {});
  let stream: MediaStream;
  try {
    stream = await streamReady;
  } catch (error) {
    void context.close();
    releaseSession();
    throw error;
  }
  const nodes: AudioNode[] = [];
  let stopped = false;
  let analyser: AnalyserNode;

  let muted = false;
  const publish = (samples: Float32Array) => {
    const pcm = resamplePcm16(samples, context.sampleRate);
    onChunk(bytesToBase64(new Uint8Array(pcm.buffer)));
    if (onLevel) {
      const levels = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(levels);
      const squareSum = levels.reduce((sum, sample) => sum + sample * sample, 0);
      onLevel(muted ? 0 : Math.min(1, Math.sqrt(squareSum / levels.length) * 4));
    }
  };

  try {
    const source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    source.connect(analyser);
    nodes.push(source, analyser);

    if (context.audioWorklet) {
      await context.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url));
      const worklet = new AudioWorkletNode(context, 'ogm-capture');
      const muted = context.createGain();
      muted.gain.value = 0;
      worklet.port.onmessage = (event: MessageEvent<Float32Array>) => publish(event.data);
      source.connect(worklet);
      worklet.connect(muted);
      muted.connect(context.destination);
      nodes.push(worklet, muted);
    } else {
      console.warn('AudioWorklet is unavailable; using legacy microphone capture.');
      const processor = context.createScriptProcessor(4096, 1, 1);
      const muted = context.createGain();
      muted.gain.value = 0;
      processor.addEventListener('audioprocess', (event) => {
        publish(event.inputBuffer.getChannelData(0));
      });
      source.connect(processor);
      processor.connect(muted);
      muted.connect(context.destination);
      nodes.push(processor, muted);
    }

    await resumed;
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length || audioTracks.some((track) => track.readyState === 'ended'))
      throw new Error('Microphone ended');
    for (const track of audioTracks) {
      track.addEventListener(
        'ended',
        () => {
          if (!stopped) onFailure?.();
        },
        { once: true },
      );
    }
  } catch (error) {
    for (const track of stream.getTracks()) track.stop();
    releaseSession();
    await context.close();
    throw error;
  }

  return {
    context,
    setMuted(isMuted) {
      muted = isMuted;
      if (isMuted) onLevel?.(0);
      for (const track of stream.getAudioTracks()) track.enabled = !isMuted;
    },
    stop() {
      if (stopped) return;
      stopped = true;
      for (const node of nodes) node.disconnect();
      for (const track of stream.getTracks()) track.stop();
      releaseSession();
      void context.close();
    },
  };
}
