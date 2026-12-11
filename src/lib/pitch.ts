// Détection de hauteur par autocorrélation (variante ACF2+), pour l'accordeur.

export function detectPitch(buf: Float32Array, sampleRate: number): number | null {
  const SIZE = buf.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.008) return null; // trop silencieux

  // On ignore les bords trop faibles.
  let r1 = 0;
  let r2 = SIZE - 1;
  const thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < SIZE / 2; i++) if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
  const b = buf.slice(r1, r2);
  const n = b.length;
  // On ne cherche qu'entre 70 Hz et 1200 Hz : le ukulélé (et un sol grave) y tiennent.
  const minLag = Math.floor(sampleRate / 1200);
  const maxLag = Math.min(n - 1, Math.ceil(sampleRate / 70));
  if (maxLag <= minLag + 2) return null;

  const c = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < n - lag; i++) sum += b[i] * b[i + lag];
    c[lag] = sum;
  }
  // Premier creux, puis le plus haut pic après.
  let d = minLag;
  while (d < maxLag && c[d] > c[d + 1]) d++;
  let maxval = -1;
  let maxpos = -1;
  for (let i = d; i <= maxLag; i++) {
    if (c[i] > maxval) {
      maxval = c[i];
      maxpos = i;
    }
  }
  if (maxpos <= 0 || maxval < c[0] * 0.3) return null; // signal pas assez périodique
  // Interpolation parabolique pour gagner en précision.
  let T0 = maxpos;
  const x1 = c[T0 - 1] ?? c[T0];
  const x2 = c[T0];
  const x3 = c[T0 + 1] ?? c[T0];
  const a = (x1 + x3 - 2 * x2) / 2;
  const bb = (x3 - x1) / 2;
  if (a) T0 = T0 - bb / (2 * a);
  const f = sampleRate / T0;
  return f > 60 && f < 1300 ? f : null;
}

export function centsOff(freq: number, target: number): number {
  return 1200 * Math.log2(freq / target);
}
