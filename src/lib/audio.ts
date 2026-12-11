// Son : corde pincée par synthèse Karplus-Strong, métronome planifié sur l'horloge audio.
import { midiToFreq } from './theory';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export function audio(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
function out(): GainNode {
  audio();
  return master!;
}

const bufferCache = new Map<number, AudioBuffer>();

/** Génère une note de corde nylon : un bruit filtré qui boucle dans une ligne à retard amortie. */
function pluckBuffer(midi: number): AudioBuffer {
  const cached = bufferCache.get(midi);
  if (cached) return cached;
  const ac = audio();
  const sr = ac.sampleRate;
  const freq = midiToFreq(midi);
  const seconds = 2.6;
  const len = Math.floor(sr * seconds);
  const buf = ac.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  const period = sr / freq;
  const N = Math.floor(period);
  const frac = period - N; // interpolation pour un accord juste
  const ring = new Float32Array(N + 2);
  // Excitation : bruit adouci (doigt plutôt que médiator), pincé un peu loin du chevalet.
  let prev = 0;
  for (let i = 0; i < ring.length; i++) {
    const w = Math.random() * 2 - 1;
    prev = prev + 0.5 * (w - prev);
    ring[i] = prev;
  }
  const decay = 0.996 - Math.min(0.006, freq / 120000);
  let idx = 0;
  let last = 0;
  for (let n = 0; n < len; n++) {
    const a = ring[idx];
    const b = ring[(idx + 1) % (N + 1)];
    const y = decay * ((1 - frac) * 0.5 * (a + b) + frac * last);
    data[n] = a;
    ring[idx] = y;
    last = y;
    idx = (idx + 1) % (N + 1);
  }
  // Attaque douce et fin propre.
  const fadeIn = Math.floor(sr * 0.002);
  for (let i = 0; i < fadeIn; i++) data[i] *= i / fadeIn;
  const fadeOut = Math.floor(sr * 0.3);
  for (let i = 0; i < fadeOut; i++) data[len - 1 - i] *= i / fadeOut;
  // Normalisation
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak > 0) for (let i = 0; i < len; i++) data[i] = (data[i] / peak) * 0.6;
  bufferCache.set(midi, buf);
  return buf;
}

export function playNote(midi: number, when = 0, gain = 0.8): void {
  const ac = audio();
  const src = ac.createBufferSource();
  src.buffer = pluckBuffer(midi);
  const g = ac.createGain();
  g.gain.value = gain;
  const tone = ac.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 4200;
  src.connect(tone).connect(g).connect(out());
  src.start(when || ac.currentTime);
}

/** Joue un accord : corde par corde, puis gratté vers le bas. */
export function playChord(midis: number[], mode: 'both' | 'arpeggio' | 'strum' = 'both'): number {
  const ac = audio();
  let t = ac.currentTime + 0.03;
  if (mode !== 'strum') {
    midis.forEach((m) => {
      playNote(m, t, 0.75);
      t += 0.32;
    });
    t += 0.35;
  }
  if (mode !== 'arpeggio') {
    midis.forEach((m, i) => playNote(m, t + i * 0.022, 0.6));
    t += 1.2;
  }
  return t - ac.currentTime;
}

export function strumAt(midis: number[], when: number, up = false, gain = 0.5): void {
  const order = up ? [...midis].reverse() : midis;
  order.forEach((m, i) => playNote(m, when + i * 0.018, gain * (up ? 0.8 : 1)));
}

/** Clic de métronome : bois sec, plus aigu sur le premier temps. */
export function click(when: number, accent = false): void {
  const ac = audio();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.value = accent ? 1760 : 1180;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(accent ? 0.6 : 0.35, when + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  osc.connect(g).connect(out());
  osc.start(when);
  osc.stop(when + 0.06);
}

export interface Tick {
  beat: number; // index du temps depuis le départ
  time: number; // heure AudioContext
}

/**
 * Métronome précis : un minuteur court regarde un peu en avance
 * et planifie les clics sur l'horloge audio (jamais avec setInterval seul).
 */
export class Metronome {
  bpm = 80;
  beatsPerBar = 4;
  sound = true;
  subdivision = 1; // 2 = croches (pour les rythmiques)
  onTick: ((t: Tick & { sub: number }) => void) | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private count = 0;
  private readonly lookahead = 0.12;
  queue: (Tick & { sub: number })[] = [];

  get running(): boolean {
    return this.timer !== null;
  }

  start(delay = 0.08): void {
    const ac = audio();
    this.stop();
    this.count = 0;
    this.queue = [];
    this.nextTime = ac.currentTime + delay;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const ac = audio();
    const step = 60 / this.bpm / this.subdivision;
    while (this.nextTime < ac.currentTime + this.lookahead) {
      const sub = this.count % this.subdivision;
      const beat = Math.floor(this.count / this.subdivision);
      if (this.sound && sub === 0) click(this.nextTime, beat % this.beatsPerBar === 0);
      const tick = { beat, sub, time: this.nextTime };
      this.queue.push(tick);
      if (this.queue.length > 64) this.queue.shift();
      this.onTick?.(tick);
      this.nextTime += step;
      this.count++;
    }
  }

  /** Dernier temps déjà entendu (pour l'affichage, à appeler dans requestAnimationFrame). */
  current(): (Tick & { sub: number }) | null {
    const now = audio().currentTime;
    let found: (Tick & { sub: number }) | null = null;
    for (const t of this.queue) if (t.time <= now) found = t;
    return found;
  }
}
