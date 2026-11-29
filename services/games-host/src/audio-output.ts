/*
 * Host-owned game audio (2026-11-29, #1636): on Kevin's iPhone a game frame's Web Audio is silent while the app's own
 * sounds play. Installed before the game's scripts, this routes every AudioContext's output through one pass-through
 * gain per context, which changes nothing by itself. When the host posts `{ ogmAudioOutput: 'host' }` with a
 * MessagePort, the frame stops sending that output to its own speakers and streams it to the host instead, which plays
 * it on the app's AudioContext. Engine-agnostic, so published builds need no rebuild.
 */
export const AUDIO_OUTPUT_FILE = '__ogm_audio_output_v1.js';

export const AUDIO_OUTPUT = `(() => {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || !window.AudioNode || window.__ogmAudioOutput) return;
  window.__ogmAudioOutput = true;
  const connect = AudioNode.prototype.connect;
  const disconnect = AudioNode.prototype.disconnect;
  const sinks = new Map();
  let port = null;
  const isDestination = (node) =>
    typeof AudioDestinationNode !== 'undefined' && node instanceof AudioDestinationNode &&
    !(typeof OfflineAudioContext !== 'undefined' && node.context instanceof OfflineAudioContext);
  const toHost = (context, sink) => {
    try { disconnect.call(sink, context.destination); } catch {}
    const processor = context.createScriptProcessor(2048, 2, 2);
    processor.onaudioprocess = (event) => {
      const input = event.inputBuffer;
      for (let c = 0; c < event.outputBuffer.numberOfChannels; c++) event.outputBuffer.getChannelData(c).fill(0);
      if (!port) return;
      const left = input.getChannelData(0).slice();
      const right = (input.numberOfChannels > 1 ? input.getChannelData(1) : input.getChannelData(0)).slice();
      let peak = 0;
      for (let i = 0; i < left.length; i += 8) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
      if (peak < 1e-5) return;
      try { port.postMessage({ sampleRate: context.sampleRate, left, right }, [left.buffer, right.buffer]); } catch {}
    };
    connect.call(sink, processor);
    connect.call(processor, context.destination);
  };
  const sinkFor = (context) => {
    let sink = sinks.get(context);
    if (sink) return sink;
    sink = context.createGain();
    sinks.set(context, sink);
    if (port) toHost(context, sink); else connect.call(sink, context.destination);
    return sink;
  };
  AudioNode.prototype.connect = function (target, ...rest) {
    if (isDestination(target)) {
      connect.call(this, sinkFor(target.context), ...rest);
      return target;
    }
    return connect.apply(this, [target, ...rest]);
  };
  AudioNode.prototype.disconnect = function (target, ...rest) {
    if (isDestination(target)) return disconnect.call(this, sinkFor(target.context), ...rest);
    return disconnect.apply(this, arguments);
  };
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || port || !event.ports[0]) return;
    if (!event.data || event.data.ogmAudioOutput !== 'host') return;
    port = event.ports[0];
    for (const [context, sink] of sinks) toHost(context, sink);
  });
})();`;
