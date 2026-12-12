// Écoute en direct : Koa capte le son pendant que la vidéo joue (son de l'onglet, ou micro),
// montre l'accord entendu, puis calcule la grille complète, calée sur le temps de la vidéo.
// Le son reste en mémoire le temps de l'analyse : il n'est jamais enregistré ni envoyé.
import { audio } from './audio';
import { detectChords, instantChord, ANALYSIS_RATE } from './chorddetect';

export type Source = 'tab' | 'mic';
export interface TimedChord { at: number; name: string; bar: number } // `at` en secondes de vidéo

export function canCaptureTab(): boolean {
  return !!navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices && !/Android|iPhone|iPad/i.test(navigator.userAgent);
}

/** Demande le son : l'onglet (ordinateur) ou le micro (téléphone). */
export async function openStream(source: Source): Promise<MediaStream> {
  if (source === 'mic') {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    // Chrome : proposer directement cet onglet, et garder le son audible pendant la capture
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
    suppressLocalAudioPlayback: false
  } as DisplayMediaStreamOptions);
  stream.getVideoTracks().forEach((t) => t.stop()); // seul le son nous intéresse
  if (!stream.getAudioTracks().length) {
    throw new Error('Le son n’a pas été partagé. Recommence et coche « Partager aussi l’audio de l’onglet ».');
  }
  return stream;
}

// vt : temps de la vidéo au début du morceau ; run : passage continu (sans pause ni saut) ; rep : temps donné par le lecteur
interface Chunk { data: Float32Array; vt: number; run: number; rate: number; rep: number }

export class Listener {
  private ctx = audio();
  private src: MediaStreamAudioSourceNode | null = null;
  private proc: ScriptProcessorNode | null = null;
  private sink: GainNode | null = null;
  private chunks: Chunk[] = [];
  private recent: Float32Array[] = [];
  private stream: MediaStream | null = null;
  /** Secondes de vidéo réellement écoutées. */
  heard = 0;
  level = 0;

  private run: { id: number; next: number; rate: number } | null = null;
  private runs = 0;

  constructor(
    private videoTime: () => number,
    private isPlaying: () => boolean,
    private videoRate: () => number = () => 1
  ) {}

  start(stream: MediaStream, onEnded: () => void): void {
    this.stream = stream;
    stream.getAudioTracks()[0]?.addEventListener('ended', onEnded);
    this.src = this.ctx.createMediaStreamSource(stream);
    this.proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.sink = this.ctx.createGain();
    this.sink.gain.value = 0; // on écoute sans rejouer le son (pas d'écho)
    this.proc.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      let s = 0;
      for (let i = 0; i < input.length; i += 16) s += input[i] * input[i];
      this.level = Math.sqrt(s / (input.length / 16));
      if (!this.isPlaying()) { this.run = null; return; } // vidéo en pause : rien à garder
      const copy = new Float32Array(input);
      // Le temps de la vidéo vient de l'horloge audio (précise) ; le lecteur, dont le temps avance par
      // paliers, sert seulement à repérer un saut, une reprise ou un changement de vitesse.
      const d = input.length / this.ctx.sampleRate;
      const rate = this.videoRate() || 1;
      const rep = this.videoTime();
      const r = this.run;
      if (!r || r.rate !== rate || Math.abs(rep - (r.next + d * rate)) > 1.5) {
        this.run = { id: ++this.runs, next: rep - d * rate, rate };
      }
      const run = this.run!;
      this.chunks.push({ data: copy, vt: run.next, run: run.id, rate, rep });
      run.next += d * rate;
      this.recent.push(copy);
      const keep = Math.ceil((2.2 * this.ctx.sampleRate) / input.length);
      while (this.recent.length > keep) this.recent.shift();
      this.heard += input.length / this.ctx.sampleRate;
    };
    this.src.connect(this.proc);
    this.proc.connect(this.sink).connect(this.ctx.destination);
  }

  stop(): void {
    this.proc?.disconnect();
    this.src?.disconnect();
    this.sink?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.proc = this.src = this.sink = null;
    this.stream = null;
  }
  get active(): boolean {
    return !!this.proc;
  }

  /** L'accord des deux dernières secondes. */
  async now(): Promise<string> {
    if (!this.recent.length) return 'N';
    const n = this.recent.reduce((a, b) => a + b.length, 0);
    const x = new Float32Array(n);
    let o = 0;
    for (const r of this.recent) { x.set(r, o); o += r.length; }
    return instantChord(x, this.ctx.sampleRate);
  }

  /**
   * Analyse tout ce qui a été écouté. Le son est découpé en passages continus (une pause, un saut
   * ou un changement de vitesse en commence un nouveau). Chaque accord est daté en temps de vidéo,
   * en tenant compte de la vitesse de lecture ; si un passage a été réécouté, la dernière écoute l'emporte.
   */
  async analyse(progress: (p: number) => void = () => {}): Promise<{ chords: TimedChord[]; bpm: number; beat: number }> {
    const sr = this.ctx.sampleRate;
    const dur = 4096 / sr; // durée réelle d'un morceau capté
    if (this.chunks.length < 8) return { chords: [], bpm: 0, beat: 0.5 };
    // Passages continus (un par lecture sans pause ni saut), recalés sur le temps moyen donné par le lecteur.
    const byRun = new Map<number, Chunk[]>();
    for (const c of this.chunks) {
      const list = byRun.get(c.run) ?? [];
      list.push(c);
      byRun.set(c.run, list);
    }
    const segs: { chunks: Chunk[]; rate: number }[] = [];
    for (const list of byRun.values()) {
      const rate = list[0].rate;
      // écart médian entre le temps donné par le lecteur (fin du morceau) et notre horloge
      const gaps = list.map((c) => c.rep - (c.vt + dur * rate)).sort((x, y) => x - y);
      const shift = gaps[Math.floor(gaps.length / 2)] ?? 0;
      segs.push({ chunks: list.map((c) => ({ ...c, vt: c.vt + shift })), rate });
    }
    const usable = segs.filter((g) => g.chunks.length >= 8);
    const total = usable.reduce((n, g) => n + g.chunks.length, 0) || 1;
    let done = 0, bpm = 0, beat = 0.5, longest = 0;
    const pieces: { from: number; to: number; chords: TimedChord[] }[] = [];
    for (const g of usable) {
      const raw = new Float32Array(g.chunks.length * 4096);
      g.chunks.forEach((c, i) => raw.set(c.data, i * 4096));
      const buf = this.ctx.createBuffer(1, raw.length, sr);
      buf.copyToChannel(raw, 0);
      const off = new OfflineAudioContext(1, Math.ceil((raw.length * ANALYSIS_RATE) / sr), ANALYSIS_RATE);
      const node = off.createBufferSource();
      node.buffer = buf;
      node.connect(off.destination);
      node.start();
      const mono = (await off.startRendering()).getChannelData(0);
      const d = await detectChords(mono, ANALYSIS_RATE, (p) => progress((done + p * g.chunks.length) / total));
      done += g.chunks.length;
      const from = g.chunks[0].vt;
      const to = from + g.chunks.length * dur * g.rate;
      if (to - from > longest) { longest = to - from; bpm = Math.round(d.bpm / g.rate); beat = d.beat * g.rate; }
      pieces.push({ from, to, chords: d.chords.map((c) => ({ at: from + c.time * g.rate, name: c.name, bar: 0 })) });
    }
    // La dernière écoute d'un passage remplace les précédentes.
    let all: TimedChord[] = [];
    const ends: { at: number; from: number; to: number }[] = [];
    for (const p of pieces) {
      all = all.filter((c) => c.at < p.from || c.at >= p.to);
      // l'accord qui sonnait juste avant ce passage continue jusqu'à son début
      all.push(...p.chords);
      ends.push({ at: p.to, from: p.from, to: p.to });
    }
    // Après un passage écouté, s'il n'y a rien d'autre : « pas d'accord »
    for (const e of ends) {
      const covered = pieces.some((p) => p.from <= e.at + 0.6 && p.to > e.at + 0.05); // passages qui se suivent : pas de trou
      if (!covered) all.push({ at: e.at, name: 'N', bar: 0 });
    }
    const merged: TimedChord[] = [];
    for (const c of all.sort((a, b) => a.at - b.at)) {
      if (merged.length && merged[merged.length - 1].name === c.name) continue;
      merged.push({ ...c, bar: Math.floor(Math.max(0, c.at) / (beat * 4)) + 1 });
    }
    while (merged.length && merged[merged.length - 1].name === 'N') merged.pop();
    progress(1);
    return { chords: merged, bpm, beat };
  }
}
