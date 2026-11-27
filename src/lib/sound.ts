// Gentle synthesized chimes (no audio files needed, works offline).
let ctx: AudioContext | null = null;

function audio(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function bell(c: AudioContext, freq: number, start: number, volume: number, length = 1.6) {
  const partials: Array<[number, number]> = [
    [1, 1],
    [2, 0.28],
    [3.01, 0.12],
  ];
  for (const [mult, amp] of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.22 * volume * amp), start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    o.connect(g).connect(c.destination);
    o.start(start);
    o.stop(start + length + 0.05);
  }
}

/** Two soft notes. Returns false when audio could not start. */
export function chime(volume = 0.7): { ok: boolean; detail: string } {
  try {
    const c = audio();
    const t = c.currentTime + 0.02;
    bell(c, 784, t, volume); // G5
    bell(c, 1046.5, t + 0.22, volume); // C6
    return { ok: true, detail: c.state };
  } catch (e) {
    return { ok: false, detail: String(e) };
  }
}

/** Repeating chime until stopped (max 60 s). */
export function ring(volume = 0.7): { stop: () => void; result: { ok: boolean; detail: string } } {
  const result = chime(volume);
  const id = window.setInterval(() => chime(volume), 2400);
  const guard = window.setTimeout(() => window.clearInterval(id), 60_000);
  return {
    result,
    stop: () => {
      window.clearInterval(id);
      window.clearTimeout(guard);
    },
  };
}
