// Reconnaissance d'accords par le modèle BTC (Park et al., « A Bi-Directional Transformer for Musical
// Chord Recognition », ISMIR 2019, licence MIT), exécuté dans le navigateur, sans serveur.
// 1. Spectre à Q constant (CQT) identique à celui de librosa : 144 bandes, 24 par octave, depuis Do1, pas de 2048.
// 2. Le transformeur bidirectionnel (8 couches, 128 dimensions), par fenêtres de 108 trames (10 s).
// Entrée : son mono à 22 050 Hz. Sortie : un accord par trame (environ 0,093 s).
// Ce module ne dépend pas du navigateur : le worker l'appelle, les tests aussi.

const SR = 22050, HOP = 2048, NB = 144, BPO = 24, T = 108, H = 128, NH = 4;
const FMIN = 440 * Math.pow(2, (24 - 69) / 12); // Do1
const NFFT = 32768;
const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const QUAL = ['min', 'maj', 'dim', 'aug', 'min6', 'maj6', 'min7', 'minmaj7', 'maj7', '7', 'dim7', 'hdim7', 'sus2', 'sus4'];

export interface Manifest { mean: number; std: number; tensors: { n: string; s: number[]; o: number }[] }
let W: Record<string, Float32Array> | null = null;
let MEAN = 0, STD = 1;

function half(h: number): number {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * Math.pow(2, e - 15) * (1 + f / 1024);
}
export function setModel(m: Manifest, bin: ArrayBuffer) {
  const h = new Uint16Array(bin);
  const table = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) table[i] = half(i);
  W = {};
  for (const t of m.tensors) {
    const n = t.s.reduce((a, b) => a * b, 1);
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = table[h[t.o + i]];
    W[t.n] = a;
  }
  // Convolutions : poids réorganisés en [décalage][sortie][entrée], lus dans l'ordre en mémoire.
  for (const name of Object.keys(W)) {
    if (!name.endsWith('conv.weight')) continue;
    const w = W[name], o3 = w.length / 3, n = Math.round(Math.sqrt(o3)); // carré H × H
    const t = new Float32Array(w.length);
    for (let o = 0; o < n; o++) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) t[k * n * n + o * n + i] = w[o * n * 3 + i * 3 + k];
    W[name + 'T'] = t;
  }
  MEAN = m.mean;
  STD = m.std;
}
export async function loadModel(base: string) {
  if (W) return;
  const [m, bin] = await Promise.all([
    fetch(base + 'models/btc-chords.json').then((r) => { if (!r.ok) throw new Error('modèle introuvable'); return r.json() as Promise<Manifest>; }),
    fetch(base + 'models/btc-chords.bin').then((r) => { if (!r.ok) throw new Error('modèle introuvable'); return r.arrayBuffer(); })
  ]);
  setModel(m, bin);
}

// ── FFT complexe (radix 2), tables précalculées ─────────────────────
const rev = new Uint32Array(NFFT);
for (let i = 0, bits = Math.log2(NFFT); i < NFFT; i++) {
  let r = 0;
  for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
  rev[i] = r;
}
const cosT = new Float32Array(NFFT / 2), sinT = new Float32Array(NFFT / 2);
for (let i = 0; i < NFFT / 2; i++) { cosT[i] = Math.cos((2 * Math.PI * i) / NFFT); sinT[i] = -Math.sin((2 * Math.PI * i) / NFFT); }
function fft(re: Float32Array, im: Float32Array) {
  for (let i = 0; i < NFFT; i++) {
    const j = rev[i];
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= NFFT; len <<= 1) {
    const half = len >> 1, step = NFFT / len;
    for (let i = 0; i < NFFT; i += len) {
      for (let k = 0, w = 0; k < half; k++, w += step) {
        const a = i + k, b = a + half;
        const wr = cosT[w], wi = sinT[w];
        const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

// ── Noyaux de la CQT (comme librosa : Hann, normalisation L1, puis × racine de la longueur) ─
interface Kern { idx: Uint32Array; re: Float32Array; im: Float32Array; L: number }
let kernels: Kern[] | null = null;
function buildKernels(): Kern[] {
  const Q = 1 / (Math.pow(2, 1 / BPO) - 1);
  const out: Kern[] = [];
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  for (let k = 0; k < NB; k++) {
    const f = FMIN * Math.pow(2, k / BPO);
    const L = (Q * SR) / f;
    const a = Math.floor(-L / 2), b = Math.floor(L / 2), len = b - a;
    re.fill(0); im.fill(0);
    let norm = 0;
    for (let i = 0; i < len; i++) norm += 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len);
    const start = NFFT / 2 - Math.floor(len / 2);
    for (let i = 0; i < len; i++) {
      const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len)) / norm;
      const ph = (2 * Math.PI * f * (a + i)) / SR;
      re[start + i] = w * Math.cos(ph);
      im[start + i] = w * Math.sin(ph);
    }
    fft(re, im);
    // conj(FFT)/N, en ne gardant que les coefficients utiles
    let max = 0;
    for (let i = 0; i < NFFT; i++) max = Math.max(max, Math.hypot(re[i], im[i]));
    const keep: number[] = [];
    for (let i = 0; i < NFFT; i++) if (Math.hypot(re[i], im[i]) > max * 1e-3) keep.push(i);
    const kr = new Float32Array(keep.length), ki = new Float32Array(keep.length);
    keep.forEach((i, j) => { kr[j] = re[i] / NFFT; ki[j] = -im[i] / NFFT; });
    out.push({ idx: Uint32Array.from(keep), re: kr, im: ki, L });
  }
  return out;
}

/** log|CQT| par tranches de 10 s (comme le modèle a été entraîné). Retourne [trames × 144]. */
export function features(x: Float32Array, progress: (p: number) => void): Float32Array[] {
  kernels ??= buildKernels();
  const chunk = SR * 10;
  const frames: Float32Array[] = [];
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  const total = Math.ceil(x.length / HOP);
  for (let s = 0; s < x.length; s += chunk) {
    const seg = x.subarray(s, Math.min(x.length, s + chunk));
    const n = 1 + Math.floor(seg.length / HOP);
    // deux trames par FFT : la première en partie réelle, la seconde en partie imaginaire
    for (let t = 0; t < n; t += 2) {
      for (let i = 0; i < NFFT; i++) {
        const j0 = t * HOP + i - NFFT / 2, j1 = j0 + HOP;
        re[i] = j0 >= 0 && j0 < seg.length ? seg[j0] : 0;
        im[i] = t + 1 < n && j1 >= 0 && j1 < seg.length ? seg[j1] : 0;
      }
      fft(re, im);
      for (let q = 0; q < 2 && t + q < n; q++) {
        const row = new Float32Array(NB);
        for (let k = 0; k < NB; k++) {
          const K = kernels[k];
          let sr = 0, si = 0;
          for (let j = 0; j < K.idx.length; j++) {
            const f = K.idx[j], g = (NFFT - f) % NFFT;
            // spectre de la trame q, séparé du mélange des deux trames
            let xr: number, xi: number;
            if (q === 0) { xr = 0.5 * (re[f] + re[g]); xi = 0.5 * (im[f] - im[g]); }
            else { xr = 0.5 * (im[f] + im[g]); xi = -0.5 * (re[f] - re[g]); }
            sr += K.re[j] * xr - K.im[j] * xi;
            si += K.re[j] * xi + K.im[j] * xr;
          }
          row[k] = Math.log(Math.hypot(sr, si) * Math.sqrt(K.L) + 1e-6); // comme librosa (scale=True)
        }
        frames.push(row);
      }
      if (frames.length % 64 < 2) progress(Math.min(1, frames.length / total));
    }
  }
  return frames;
}

// ── Le transformeur ─────────────────────────────────────────────────
/**
 * y[t] += x[t + shift] · Wᵀ pour chaque trame (lignes hors limites ignorées). x [T × din], W [dout × din].
 * Quatre sorties à la fois : chaque valeur de x lue sert quatre fois.
 */
function matAcc(x: Float32Array, din: number, w: Float32Array, wOff: number, dout: number, y: Float32Array, shift = 0) {
  for (let t = 0; t < T; t++) {
    const tt = t + shift;
    if (tt < 0 || tt >= T) continue;
    const xo = tt * din, yo = t * dout;
    let o = 0;
    for (; o + 3 < dout; o += 4) {
      const w0 = wOff + o * din, w1 = w0 + din, w2 = w1 + din, w3 = w2 + din;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let i = 0; i < din; i++) {
        const v = x[xo + i];
        s0 += v * w[w0 + i]; s1 += v * w[w1 + i]; s2 += v * w[w2 + i]; s3 += v * w[w3 + i];
      }
      y[yo + o] += s0; y[yo + o + 1] += s1; y[yo + o + 2] += s2; y[yo + o + 3] += s3;
    }
    for (; o < dout; o++) {
      let s0 = 0;
      const w0 = wOff + o * din;
      for (let i = 0; i < din; i++) s0 += x[xo + i] * w[w0 + i];
      y[yo + o] += s0;
    }
  }
}
/** y = x · Wᵀ (+ b), x [T × din], W [dout × din] */
function linear(x: Float32Array, din: number, w: Float32Array, dout: number, b?: Float32Array): Float32Array {
  const y = new Float32Array(T * dout);
  if (b) for (let t = 0; t < T; t++) y.set(b, t * dout);
  matAcc(x, din, w, 0, dout, y);
  return y;
}
function layerNorm(x: Float32Array, g: Float32Array, b: Float32Array): Float32Array {
  const y = new Float32Array(x.length);
  for (let t = 0; t < T; t++) {
    const o = t * H;
    let m = 0;
    for (let i = 0; i < H; i++) m += x[o + i];
    m /= H;
    let v = 0;
    for (let i = 0; i < H; i++) v += (x[o + i] - m) ** 2;
    const sd = Math.sqrt(v / (H - 1)) + 1e-6; // écart-type non biaisé, comme le modèle d'origine
    for (let i = 0; i < H; i++) y[o + i] = (g[i] * (x[o + i] - m)) / sd + b[i];
  }
  return y;
}
/** Convolution de noyau 3, complétée d'un zéro de chaque côté, puis ReLU. wT [3][out][in] */
function convRelu(x: Float32Array, wT: Float32Array, b: Float32Array): Float32Array {
  const y = new Float32Array(T * H);
  for (let t = 0; t < T; t++) y.set(b, t * H);
  for (let k = 0; k < 3; k++) matAcc(x, H, wT, k * H * H, H, y, k - 1);
  for (let i = 0; i < y.length; i++) if (y[i] < 0) y[i] = 0;
  return y;
}
function attention(x: Float32Array, p: string, forward: boolean): Float32Array {
  const q = linear(x, H, W![p + 'query_linear.weight'], H);
  const k = linear(x, H, W![p + 'key_linear.weight'], H);
  const v = linear(x, H, W![p + 'value_linear.weight'], H);
  const d = H / NH, scale = 1 / Math.sqrt(d);
  const ctx = new Float32Array(T * H);
  const lg = new Float32Array(T);
  for (let h = 0; h < NH; h++) {
    const ho = h * d;
    for (let i = 0; i < T; i++) {
      const lo = forward ? 0 : i, hi = forward ? i : T - 1; // vers le passé, ou vers le futur
      let max = -Infinity;
      for (let j = lo; j <= hi; j++) {
        let s = 0;
        for (let c = 0; c < d; c++) s += q[i * H + ho + c] * k[j * H + ho + c];
        lg[j] = s * scale;
        if (lg[j] > max) max = lg[j];
      }
      let sum = 0;
      for (let j = lo; j <= hi; j++) { lg[j] = Math.exp(lg[j] - max); sum += lg[j]; }
      for (let j = lo; j <= hi; j++) {
        const a = lg[j] / sum;
        for (let c = 0; c < d; c++) ctx[i * H + ho + c] += a * v[j * H + ho + c];
      }
    }
  }
  return linear(ctx, H, W![p + 'output_linear.weight'], H);
}
function block(x: Float32Array, p: string, forward: boolean): Float32Array {
  const a = attention(layerNorm(x, W![p + 'layer_norm_mha.gamma'], W![p + 'layer_norm_mha.beta']), p + 'mha.', forward);
  const r = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) r[i] = x[i] + a[i];
  const n = layerNorm(r, W![p + 'layer_norm_ffn.gamma'], W![p + 'layer_norm_ffn.beta']);
  const h1 = convRelu(n, W![p + 'ffn.0.conv.weightT'], W![p + 'ffn.0.conv.bias']);
  const h2 = convRelu(h1, W![p + 'ffn.1.conv.weightT'], W![p + 'ffn.1.conv.bias']);
  for (let i = 0; i < r.length; i++) r[i] += h2[i];
  return r;
}
let timing: Float32Array | null = null;
function timingSignal(): Float32Array {
  const s = new Float32Array(T * H), n = H / 2, inc = Math.log(1e4) / (n - 1);
  for (let t = 0; t < T; t++) for (let i = 0; i < n; i++) {
    const v = t * Math.exp(-i * inc);
    s[t * H + i] = Math.sin(v);
    s[t * H + n + i] = Math.cos(v);
  }
  return s;
}
function window108(feat: Float32Array): Uint8Array {
  timing ??= timingSignal();
  let x = linear(feat, NB, W!['embedding_proj.weight'], H);
  for (let i = 0; i < x.length; i++) x[i] += timing[i];
  for (let l = 0; l < 8; l++) {
    const p = `L${l}.`;
    const a = block(x, p + 'attn_block.', true);
    const b = block(x, p + 'backward_attn_block.', false);
    const cat = new Float32Array(T * 2 * H);
    for (let t = 0; t < T; t++) { cat.set(a.subarray(t * H, t * H + H), t * 2 * H); cat.set(b.subarray(t * H, t * H + H), t * 2 * H + H); }
    x = linear(cat, 2 * H, W![p + 'linear.weight'], H, W![p + 'linear.bias']);
  }
  x = layerNorm(x, W!['layer_norm.gamma'], W!['layer_norm.beta']);
  const logits = linear(x, H, W!['output_layer.output_projection.weight'], 170, W!['output_layer.output_projection.bias']);
  const out = new Uint8Array(T);
  for (let t = 0; t < T; t++) {
    let best = 0;
    for (let c = 1; c < 170; c++) if (logits[t * 170 + c] > logits[t * 170 + best]) best = c;
    out[t] = best;
  }
  return out;
}

export function labelOf(i: number): string {
  if (i === 169) return 'N';
  if (i === 168) return 'X';
  return ROOTS[Math.floor(i / 14)] + ':' + QUAL[i % 14];
}


/** Un accord (indice 0 à 169) par trame de 10/108 s. */
export function recognize(audio: Float32Array, progress: (p: number) => void = () => {}): Uint8Array {
  if (!W) throw new Error('modèle non chargé');
  const frames = features(audio, (p) => progress(p * 0.4));
  const n = frames.length;
  const labels = new Uint8Array(n);
  const win = new Float32Array(T * NB);
  for (let s = 0; s < n; s += T) {
    win.fill(0); // complété par des zéros (après normalisation), comme à l'entraînement
    for (let t = 0; t < T && s + t < n; t++) {
      const row = frames[s + t];
      for (let k = 0; k < NB; k++) win[t * NB + k] = (row[k] - MEAN) / STD;
    }
    labels.set(window108(win).subarray(0, Math.min(T, n - s)), s);
    progress(0.4 + 0.6 * Math.min(1, (s + T) / n));
  }
  return labels;
}
export const FRAME = 10 / T;
