(() => {
  // Keep canonical() and fingerprintText() in sync with packages/host/src/replay.ts.
  function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object')
      return `{${Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
        .join(',')}}`;
    return JSON.stringify(value) ?? 'undefined';
  }

  function fingerprintText(input) {
    const words = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
    for (let index = 0; index < input.length; index += 1) {
      const code = input.charCodeAt(index);
      for (let lane = 0; lane < words.length; lane += 1) {
        words[lane] = Math.imul(words[lane] ^ (code + lane * 0x9e37), 0x01000193 + lane * 2) >>> 0;
        words[lane] = (words[lane] ^ (words[lane] >>> 13)) >>> 0;
      }
    }
    return words.map((word) => word.toString(16).padStart(8, '0')).join('');
  }

  const readState = globalThis.__ogmState;
  globalThis.__ogmCanonical = canonical;
  globalThis.__ogmFingerprint = (state) => fingerprintText(canonical(state));
  globalThis.__ogmStateJson = (tick, trace) => {
    const state = readState();
    let json = canonical(state);
    const hash = fingerprintText(json);
    if (trace) return `{"tick":${tick},"fingerprint":"${hash}"}`;
    // Replay fingerprints also cover JavaScript-only values. Keep their hashes
    // while using JSON's normal representation when the canonical text is not JSON.
    try {
      JSON.parse(json);
    } catch {
      json = canonical(JSON.parse(JSON.stringify(state) ?? 'null'));
    }
    return `{"tick":${tick},"state":${json},"fingerprint":"${hash}"}`;
  };
})();
