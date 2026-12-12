// Détection d'accords à l'écoute d'un enregistrement, entièrement dans le navigateur.
// 1. Chromagramme : l'énergie de chacune des 12 notes, trame par trame (FFT).
// 2. Tempo et temps : à partir des attaques (flux spectral), par autocorrélation.
// 3. Un accord par temps : on compare les 12 notes (et la basse) à des modèles d'accords,
//    puis on lisse avec Viterbi pour éviter les changements parasites.
// 4. Une grille en mesures de 4 temps, avec le premier temps placé là où les accords changent le plus.

export const ANALYSIS_RATE = 22050; // fréquence demandée par le modèle d'IA (BTC)
const CLASSIC_RATE = 11025; // fréquence de l'analyse classique (tempo, temps, et secours)
/** Réglages (exposés pour les tests). */
export const OPTS = { bassW: 0.3, compress: 0, change: 0.09, seventh: 0.035, floor: false, tempoComb: true, refine: true };
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export interface DetectedChord {
  time: number; // secondes
  name: string; // « N » = pas d'accord (silence, batterie seule)
  bar: number; // numéro de mesure, à partir de 1
}
export interface Detection {
  bpm: number;
  beat: number; // durée d'un temps, en secondes
  firstBeat: number; // instant du premier temps de la première mesure
  chords: DetectedChord[]; // changements d'accord seulement
  bars: string[][]; // par mesure : un accord, ou deux (le second au 3e temps)
  duration: number;
}

// ── FFT (radix 2, en place) ─────────────────────────────────────────
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

interface Spectra {
  tuning: number;
  chroma: Float32Array[]; // 12 valeurs par trame (médiums et aigus)
  bass: Float32Array[]; // 12 valeurs par trame (graves)
  hop: number; // secondes entre deux trames
}

/** Chromagramme : chaque case de fréquence est versée dans sa note (pondération triangulaire). */
async function chromagram(x: Float32Array, sr: number, progress: (p: number) => void): Promise<Spectra> {
  const N = 4096, H = 1024;
  const win = hann(N);
  const bins = N / 2;
  const tuning = estimateTuning(x, sr, N, win);
  // Pour chaque case : note la plus proche et poids (1 au centre du demi-ton, 0 au bord).
  const pc = new Int8Array(bins).fill(-1);
  const w = new Float32Array(bins);
  const isBass = new Uint8Array(bins);
  for (let k = 1; k < bins; k++) {
    const f = (k * sr) / N;
    if (f < 50 || f > 2000) continue;
    const midi = 69 + 12 * Math.log2(f / 440) - tuning;
    const near = Math.round(midi);
    pc[k] = ((near % 12) + 12) % 12;
    w[k] = Math.max(0, 1 - 2 * Math.abs(midi - near));
    isBass[k] = f < 220 ? 1 : 0;
  }
  const chroma: Float32Array[] = [], bass: Float32Array[] = [];
  const re = new Float32Array(N), im = new Float32Array(N);
  const frames = Math.max(0, Math.floor((x.length - N) / H) + 1);
  for (let t = 0; t < frames; t++) {
    const off = t * H;
    for (let i = 0; i < N; i++) { re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const c = new Float32Array(12), b = new Float32Array(12);
    for (let k = 1; k < bins; k++) {
      if (pc[k] < 0 || w[k] === 0) continue;
      const mag = OPTS.compress ? Math.log1p(OPTS.compress * Math.hypot(re[k], im[k])) : Math.sqrt(Math.hypot(re[k], im[k])); // compression : les notes faibles comptent aussi
      if (isBass[k]) b[pc[k]] += mag * w[k];
      else c[pc[k]] += mag * w[k];
    }
    chroma.push(c);
    bass.push(b);
    if (t % 200 === 0) { progress((t / frames) * 0.6); await tick(); }
  }
  return { chroma, bass, hop: H / sr, tuning };
}

/**
 * Accordage de l'enregistrement, en demi-tons par rapport au La 440 (entre -0,5 et +0,5) :
 * moyenne circulaire de l'écart des pics du spectre au demi-ton le plus proche.
 */
function estimateTuning(x: Float32Array, sr: number, N: number, win: Float32Array): number {
  const re = new Float32Array(N), im = new Float32Array(N);
  const frames = Math.floor((x.length - N) / N);
  let sx = 0, sy = 0;
  for (let t = 0; t < frames; t += 4) {
    const off = t * N;
    for (let i = 0; i < N; i++) { re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const mag = new Float32Array(N / 2);
    for (let k = 0; k < N / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
    for (let k = 2; k < N / 2 - 1; k++) {
      const f = (k * sr) / N;
      if (f < 100 || f > 1500) continue;
      if (mag[k] <= mag[k - 1] || mag[k] < mag[k + 1]) continue;
      // Position fine du pic (interpolation parabolique)
      const a = mag[k - 1], b = mag[k], c = mag[k + 1];
      const d = (0.5 * (a - c)) / (a - 2 * b + c || 1);
      const midi = 69 + 12 * Math.log2((((k + d) * sr) / N) / 440);
      const dev = midi - Math.round(midi);
      sx += b * Math.cos(2 * Math.PI * dev);
      sy += b * Math.sin(2 * Math.PI * dev);
    }
  }
  return sx || sy ? Math.atan2(sy, sx) / (2 * Math.PI) : 0;
}

/** Tempo et position des temps, à partir du flux spectral (les attaques). */
async function beats(x: Float32Array, sr: number, progress: (p: number) => void): Promise<{ beat: number; phase: number; bpm: number }> {
  const N = 1024, H = 256;
  const win = hann(N);
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(N / 2);
  const frames = Math.max(0, Math.floor((x.length - N) / H) + 1);
  const onset = new Float32Array(frames);
  for (let t = 0; t < frames; t++) {
    const off = t * H;
    for (let i = 0; i < N; i++) { re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const cur = new Float32Array(N / 2);
    let flux = 0;
    for (let k = 1; k < N / 2; k++) {
      cur[k] = Math.log1p(100 * Math.hypot(re[k], im[k]));
      const d = cur[k] - prev[k];
      if (d > 0) flux += d;
    }
    onset[t] = flux;
    prev = cur;
    if (t % 800 === 0) { progress(0.6 + (t / frames) * 0.25); await tick(); }
  }
  // Retirer la tendance (moyenne glissante sur ~1 s)
  const fps = sr / H;
  const span = Math.round(fps);
  const env = new Float32Array(frames);
  let acc = 0;
  for (let i = 0; i < frames; i++) {
    acc += onset[i];
    if (i >= span) acc -= onset[i - span];
    env[i] = Math.max(0, onset[i] - acc / Math.min(i + 1, span));
  }
  // Autocorrélation entre 60 et 180 bpm, avec une préférence douce autour de 110 bpm.
  let best = { lag: Math.round((fps * 60) / 100), score: -1 };
  for (let bpm = 60; bpm <= 180; bpm += 0.5) {
    const lag = (fps * 60) / bpm;
    const l0 = Math.floor(lag), fr = lag - l0;
    const ac = (L: number) => {
      const a0 = Math.floor(L), f0 = L - a0;
      let v = 0;
      for (let i = 0; i + a0 + 1 < frames; i++) v += env[i] * (env[i + a0] * (1 - f0) + env[i + a0 + 1] * f0);
      return v;
    };
    let s = OPTS.tempoComb ? ac(lag) + 0.5 * ac(2 * lag) + 0.5 * ac(4 * lag) : ac(lag);
    void l0; void fr;
    s *= Math.exp(-0.5 * Math.log2(bpm / 110) ** 2 / 0.9 ** 2);
    if (s > best.score) best = { lag, score: s };
  }
  const period = best.lag;
  // Phase : le décalage qui aligne le mieux la grille de temps sur les attaques.
  let phase = 0, top = -1;
  for (let p = 0; p < period; p += 1) {
    let s = 0;
    for (let t = p; t < frames; t += period) s += env[Math.round(t)] ?? 0;
    if (s > top) { top = s; phase = p; }
  }
  return { beat: period / fps, phase: phase / fps + N / 2 / sr, bpm: Math.round((60 * fps) / period) };
}

// ── Modèles d'accords ───────────────────────────────────────────────
interface Model { name: string; root: number; v: Float32Array }
const MODELS: Model[] = [];
for (let r = 0; r < 12; r++) {
  for (const [suf, iv, wts] of [
    ['', [0, 4, 7], [1, 0.9, 0.85]],
    ['m', [0, 3, 7], [1, 0.9, 0.85]],
    ['7', [0, 4, 7, 10], [1, 0.85, 0.8, 0.7]]
  ] as [string, number[], number[]][]) {
    const v = new Float32Array(12);
    iv.forEach((i, k) => (v[(r + i) % 12] = wts[k]));
    MODELS.push({ name: NAMES[r] + suf, root: r, v });
  }
}

function normalize(v: Float32Array): Float32Array {
  let n = 0;
  for (const a of v) n += a * a;
  n = Math.sqrt(n) || 1;
  return v.map((a) => a / n);
}
function cos(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < 12; i++) s += a[i] * b[i];
  return s;
}

/** Analyse classique (modèles d'accords et Viterbi) : sert pour le tempo et en secours. */
export async function detectChordsClassic(x: Float32Array, sr = CLASSIC_RATE, progress: (p: number) => void = () => {}): Promise<Detection> {
  const duration = x.length / sr;
  const spec = await chromagram(x, sr, progress);
  const bt = await beats(x, sr, progress);
  const { chroma, bass, hop } = spec;

  // Énergie de chaque trame, pour repérer les passages sans accord.
  const energy = chroma.map((c) => c.reduce((a, b) => a + b, 0));
  const loud = [...energy].sort((a, b) => a - b)[Math.floor(energy.length * 0.9)] || 1;

  // Moyenne par temps
  const beatTimes: number[] = [];
  let t0 = bt.phase % bt.beat;
  for (let t = t0; t < duration; t += bt.beat) beatTimes.push(t);
  const nb = beatTimes.length;
  const scores: Float32Array[] = [];
  const silent: boolean[] = [];
  for (let i = 0; i < nb; i++) {
    const a = Math.floor(beatTimes[i] / hop), b = Math.max(a + 1, Math.floor((beatTimes[i] + bt.beat) / hop));
    const c = new Float32Array(12), bs = new Float32Array(12);
    let e = 0, n = 0;
    for (let f = a; f < b && f < chroma.length; f++) {
      for (let k = 0; k < 12; k++) { c[k] += chroma[f][k]; bs[k] += bass[f][k]; }
      e += energy[f];
      n++;
    }
    silent.push(!n || e / n < loud * 0.08);
    // Retirer le « fond » commun aux 12 notes, pour faire ressortir l'accord.
    const min = OPTS.floor ? Math.min(...c) : 0;
    const cn = normalize(c.map((v) => Math.max(0, v - min)));
    const bn = normalize(bs.map((v) => Math.max(0, v - Math.min(...bs))));
    scores.push(Float32Array.from(MODELS, (m) => cos(cn, normalize(m.v)) + OPTS.bassW * bn[m.root] - (m.name.endsWith('7') ? OPTS.seventh : 0)));
  }
  progress(0.9);

  // Viterbi : rester sur le même accord ne coûte rien, changer coûte un peu.
  const S = MODELS.length, CHANGE = OPTS.change;
  const back: Int16Array[] = [];
  let prev = new Float32Array(S);
  for (let i = 0; i < nb; i++) {
    const cur = new Float32Array(S);
    const bk = new Int16Array(S);
    let bestPrev = 0;
    for (let s = 1; s < S; s++) if (prev[s] > prev[bestPrev]) bestPrev = s;
    for (let s = 0; s < S; s++) {
      const stay = prev[s], move = prev[bestPrev] - CHANGE;
      if (stay >= move) { cur[s] = stay + scores[i][s]; bk[s] = s; }
      else { cur[s] = move + scores[i][s]; bk[s] = bestPrev; }
    }
    back.push(bk);
    prev = cur;
  }
  const path = new Int16Array(nb);
  let s = 0;
  for (let k = 1; k < S; k++) if (prev[k] > prev[s]) s = k;
  for (let i = nb - 1; i >= 0; i--) { path[i] = s; s = back[i][s]; }
  const perBeat = Array.from(path, (p, i) => (silent[i] ? 'N' : MODELS[p].name));

  // Premier temps des mesures : là où les changements d'accord tombent le plus souvent.
  const changeAt = [0, 0, 0, 0];
  for (let i = 1; i < nb; i++) if (perBeat[i] !== perBeat[i - 1]) changeAt[i % 4] += 1;
  const down = changeAt.indexOf(Math.max(...changeAt));

  // Mesures de 4 temps (la première peut être incomplète : levée)
  const bars: string[][] = [];
  const pick = (list: string[]) => {
    const real = list.filter((c) => c !== 'N');
    if (!real.length) return 'N';
    const count = new Map<string, number>();
    real.forEach((c, k) => count.set(c, (count.get(c) ?? 0) + (k === 0 ? 1.2 : 1)));
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  const firstBar = down === 0 ? 0 : down - 4;
  for (let i = firstBar; i < nb; i += 4) {
    const beatsOf = [0, 1, 2, 3].map((k) => perBeat[i + k]).filter((c) => c !== undefined);
    const h1 = pick(beatsOf.slice(0, 2)), h2 = pick(beatsOf.slice(2));
    bars.push(h1 === h2 || h2 === 'N' || beatsOf.length < 3 ? [h1] : h1 === 'N' ? [h2] : [h1, h2]);
  }
  // Retirer le silence du début et de la fin
  while (bars.length && bars[0].every((c) => c === 'N')) bars.shift();
  while (bars.length && bars[bars.length - 1].every((c) => c === 'N')) bars.pop();

  // Les changements, datés (pour suivre la chanson pendant l'écoute). L'instant exact de chaque changement
  // est recherché trame par trame autour du temps où il a été repéré.
  const byName = new Map(MODELS.map((m) => [m.name, normalize(m.v)]));
  const frameFit = (f: number, name: string) => {
    const v = byName.get(name);
    if (!v || !chroma[f]) return 0;
    return cos(normalize(chroma[f]), v);
  };
  const chords: DetectedChord[] = [];
  for (let i = 0; i < nb; i++) {
    const name = perBeat[i];
    if (chords.length && chords[chords.length - 1].name === name) continue;
    let time = beatTimes[i];
    const before = chords.length ? chords[chords.length - 1].name : null;
    if (OPTS.refine && before && before !== 'N' && name !== 'N') {
      const a = Math.max(0, Math.floor((beatTimes[i] - bt.beat) / hop));
      const b = Math.min(chroma.length - 1, Math.floor((beatTimes[i] + bt.beat) / hop));
      let run = 0, best = 0, at = Math.floor(beatTimes[i] / hop);
      // Gain cumulé si l'on passe au nouvel accord à partir de la trame f.
      const gains: number[] = [];
      for (let f = a; f <= b; f++) gains.push(frameFit(f, name) - frameFit(f, before));
      const total = gains.reduce((x, y) => x + y, 0);
      for (let k = 0; k < gains.length; k++) {
        const score = total - run; // trames k..fin sur le nouvel accord
        if (score > best) { best = score; at = a + k; }
        run += gains[k];
      }
      time = Math.max(chords[chords.length - 1].time + hop, at * hop + (4096 / 2) / sr * 0.5);
    }
    chords.push({ time, name, bar: Math.floor((i - firstBar) / 4) + 1 });
  }
  progress(1);
  const firstBeat = beatTimes[Math.max(0, firstBar)] ?? 0;
  return { bpm: bt.bpm, beat: bt.beat, firstBeat, chords, bars, duration };
}

/** La grille au format ChordPro de Koa (sans paroles). */
export function detectionToChordPro(d: Detection, title: string, from: string): string {
  const out = [
    `{title: ${title}}`,
    `{tempo: ${d.bpm}}`,
    '{time: 4/4}',
    '{x_grid: true}',
    `{x_from: ${from}}`,
    '{x_note: Accords détectés à l’écoute de ton fichier, à vérifier à l’oreille. Rien n’a quitté ton appareil.}',
    '',
    '{start_of_verse: Morceau}'
  ];
  let last = 'C';
  const bars = d.bars.map((b) => b.map((c) => (c === 'N' ? last : (last = c))));
  for (let i = 0; i < bars.length; i += 4) {
    out.push(bars.slice(i, i + 4).map((b) => (b.length === 2 ? `[${b[0]}:2] [${b[1]}:2]` : `[${b[0]}]`)).join(' '));
  }
  return out.join('\n');
}

/** L'accord qui sonne dans un court extrait (écoute en direct). « N » si c'est trop faible ou trop flou. */
export async function instantChord(x: Float32Array, sr: number): Promise<string> {
  if (x.length < 4096) return 'N';
  let rms = 0;
  for (let i = 0; i < x.length; i++) rms += x[i] * x[i];
  if (Math.sqrt(rms / x.length) < 0.004) return 'N';
  const spec = await chromagram(x, sr, () => {});
  const c = new Float32Array(12), b = new Float32Array(12);
  for (let f = 0; f < spec.chroma.length; f++) for (let k = 0; k < 12; k++) { c[k] += spec.chroma[f][k]; b[k] += spec.bass[f][k]; }
  const cn = normalize(c), bn = normalize(b.map((v) => Math.max(0, v - Math.min(...b))));
  let best = 'N', top = 0.55;
  for (const m of MODELS) {
    const s = cos(cn, normalize(m.v)) + OPTS.bassW * bn[m.root] - (m.name.endsWith('7') ? OPTS.seventh : 0);
    if (s > top) { top = s; best = m.name; }
  }
  return best;
}

// ── Le modèle d'IA BTC ──────────────────────────────────────────────
const BTC_ROOT: Record<string, string> = { C: 'C', 'C#': 'C#', D: 'D', 'D#': 'Eb', E: 'E', F: 'F', 'F#': 'F#', G: 'G', 'G#': 'Ab', A: 'A', 'A#': 'Bb', B: 'B' };
const BTC_QUAL: Record<string, string> = {
  maj: '', min: 'm', '7': '7', min7: 'm7', maj7: 'maj7', sus4: 'sus4', sus2: 'sus2', dim: 'dim', dim7: 'dim7',
  hdim7: 'm7b5', aug: 'aug', min6: 'm6', maj6: '6', minmaj7: 'm'
};
const ROOTS_BTC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const QUAL_BTC = ['min', 'maj', 'dim', 'aug', 'min6', 'maj6', 'min7', 'minmaj7', 'maj7', '7', 'dim7', 'hdim7', 'sus2', 'sus4'];
/** Nom Koa d'une classe du modèle (0 à 169). « N » : pas d'accord ; 168 (inconnu) : null. */
export function btcName(i: number): string | null {
  if (i === 169) return 'N';
  if (i >= 168) return null;
  return BTC_ROOT[ROOTS_BTC[Math.floor(i / 14)]] + BTC_QUAL[QUAL_BTC[i % 14]];
}

export type Recognizer = (x22050: Float32Array, progress: (p: number) => void) => Promise<{ labels: Uint8Array; unit: number }>;
let recognizer: Recognizer | null = null;
/** Le modèle à utiliser (le worker dans le navigateur ; injecté dans les tests). */
export function setRecognizer(r: Recognizer | null): void {
  recognizer = r;
}

/** Segments d'accords à partir des trames, sans les accords trop brefs (moins de ~0,45 s). */
function segments(labels: Uint8Array, unit: number): { time: number; name: string }[] {
  const names: string[] = [];
  let last = 'N';
  for (const l of labels) names.push((last = btcName(l) ?? last));
  let segs: { start: number; len: number; name: string }[] = [];
  names.forEach((n, i) => {
    const s = segs[segs.length - 1];
    if (s && s.name === n) s.len++;
    else segs.push({ start: i, len: 1, name: n });
  });
  const MIN = 5;
  for (;;) {
    let k = -1;
    for (let i = 0; i < segs.length; i++) if (segs[i].len < MIN && (k < 0 || segs[i].len < segs[k].len)) k = i;
    if (k < 0 || segs.length < 2) break;
    const prev = segs[k - 1], next = segs[k + 1];
    const into = !prev ? next : !next ? prev : prev.len >= next.len ? prev : next;
    if (into === prev) prev.len += segs[k].len;
    else { next.start = segs[k].start; next.len += segs[k].len; }
    segs.splice(k, 1);
    // refusionner deux voisins devenus identiques
    segs = segs.reduce<typeof segs>((acc, s2) => {
      const a = acc[acc.length - 1];
      if (a && a.name === s2.name) a.len += s2.len;
      else acc.push({ ...s2 });
      return acc;
    }, []);
  }
  return segs.map((s2) => ({ time: s2.start * unit, name: s2.name }));
}

function decimate2(x: Float32Array): Float32Array {
  const y = new Float32Array(Math.floor(x.length / 2));
  for (let i = 0; i < y.length; i++) y[i] = 0.5 * (x[2 * i] + x[2 * i + 1]);
  return y;
}

/**
 * Analyse un signal mono à 22 050 Hz : tempo et temps par l'analyse classique, accords par le modèle d'IA BTC.
 * Si le modèle n'est pas disponible (hors connexion la première fois…), l'analyse classique prend le relais.
 */
export async function detectChords(x: Float32Array, sr = ANALYSIS_RATE, progress: (p: number) => void = () => {}): Promise<Detection & { engine: 'ia' | 'classique' }> {
  const low = sr === ANALYSIS_RATE ? decimate2(x) : x;
  const classic = await detectChordsClassic(low, sr === ANALYSIS_RATE ? CLASSIC_RATE : sr, (p) => progress(p * 0.2));
  if (!recognizer || sr !== ANALYSIS_RATE) return { ...classic, engine: 'classique' };
  let fr: { labels: Uint8Array; unit: number };
  try {
    fr = await recognizer(x, (p) => progress(0.2 + 0.8 * p));
  } catch (e) {
    console.warn('Modèle d’accords indisponible, analyse classique :', e);
    return { ...classic, engine: 'classique' };
  }
  const segs = segments(fr.labels, fr.unit);
  const { beat, firstBeat } = classic;
  const barOf = (t: number) => Math.max(1, Math.floor((t - firstBeat) / (beat * 4)) + 1);
  const chords: DetectedChord[] = segs.map((g) => ({ time: g.time, name: g.name, bar: barOf(g.time) }));
  // Mesures : l'accord le plus présent sur chaque demi-mesure
  const nameAt = (t: number) => {
    let n = 'N';
    for (const g of segs) { if (g.time <= t) n = g.name; else break; }
    return n;
  };
  const halfBar = (t0: number) => {
    const count = new Map<string, number>();
    for (let k = 0; k < 8; k++) {
      const n = nameAt(t0 + (k + 0.5) * (beat / 4));
      count.set(n, (count.get(n) ?? 0) + (n === 'N' ? 0.5 : 1));
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  const bars: string[][] = [];
  for (let t = firstBeat; t < classic.duration; t += beat * 4) {
    const h1 = halfBar(t), h2 = halfBar(t + beat * 2);
    bars.push(h1 === h2 || h2 === 'N' ? [h1] : h1 === 'N' ? [h2] : [h1, h2]);
  }
  while (bars.length && bars[0].every((c) => c === 'N')) bars.shift();
  while (bars.length && bars[bars.length - 1].every((c) => c === 'N')) bars.pop();
  progress(1);
  return { ...classic, chords, bars, engine: 'ia' };
}
