// Théorie musicale pour le ukulélé : notes, accords, doigtés, transposition.

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const FR_NOTE: Record<string, string> = {
  C: 'Do', 'C#': 'Do♯', Db: 'Ré♭', D: 'Ré', 'D#': 'Ré♯', Eb: 'Mi♭', E: 'Mi', F: 'Fa', 'F#': 'Fa♯', Gb: 'Sol♭',
  G: 'Sol', 'G#': 'Sol♯', Ab: 'La♭', A: 'La', 'A#': 'La♯', Bb: 'Si♭', B: 'Si', Cb: 'Do♭', 'E#': 'Mi♯', Fb: 'Fa♭', 'B#': 'Si♯'
};
const PC: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11
};

/** Cordes du ukulélé, de la plus proche du menton (G) à la plus aiguë (A). */
export const STRINGS = [
  { name: 'G', fr: 'Sol', midi: 67, lowMidi: 55 },
  { name: 'C', fr: 'Do', midi: 60, lowMidi: 60 },
  { name: 'E', fr: 'Mi', midi: 64, lowMidi: 64 },
  { name: 'A', fr: 'La', midi: 69, lowMidi: 69 }
] as const;

export const FINGER_NAMES = ['', 'index', 'majeur', 'annulaire', 'auriculaire'] as const;

export function stringMidi(i: number, lowG = false): number {
  return lowG ? STRINGS[i].lowMidi : STRINGS[i].midi;
}
export function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}
export function pcName(pc: number): string {
  return NOTE_NAMES[((pc % 12) + 12) % 12];
}
export function frNote(name: string): string {
  return FR_NOTE[name] ?? name;
}
export function midiName(m: number): { letter: string; fr: string; octave: number } {
  const letter = pcName(m);
  return { letter, fr: frNote(letter), octave: Math.floor(m / 12) - 1 };
}

// ── Qualités d'accords ──────────────────────────────────────────────
interface Quality {
  suffix: string;
  fr: string;
  intervals: number[];
  optional?: number[]; // intervalles qu'on peut omettre (la quinte, souvent)
}
export const QUALITIES: Quality[] = [
  { suffix: '', fr: 'majeur', intervals: [0, 4, 7] },
  { suffix: 'm', fr: 'mineur', intervals: [0, 3, 7] },
  { suffix: '7', fr: '7', intervals: [0, 4, 7, 10], optional: [7] },
  { suffix: 'm7', fr: 'mineur 7', intervals: [0, 3, 7, 10], optional: [7] },
  { suffix: 'maj7', fr: 'majeur 7', intervals: [0, 4, 7, 11], optional: [7] },
  { suffix: '6', fr: '6', intervals: [0, 4, 7, 9], optional: [7] },
  { suffix: 'm6', fr: 'mineur 6', intervals: [0, 3, 7, 9], optional: [7] },
  { suffix: 'sus2', fr: 'sus2', intervals: [0, 2, 7] },
  { suffix: 'sus4', fr: 'sus4', intervals: [0, 5, 7] },
  { suffix: '7sus4', fr: '7 sus4', intervals: [0, 5, 7, 10], optional: [7] },
  { suffix: 'add9', fr: 'add9', intervals: [0, 2, 4, 7], optional: [7] },
  { suffix: '9', fr: '9', intervals: [0, 2, 4, 7, 10], optional: [7, 0] },
  { suffix: 'dim', fr: 'diminué', intervals: [0, 3, 6] },
  { suffix: 'dim7', fr: 'diminué 7', intervals: [0, 3, 6, 9] },
  { suffix: 'm7b5', fr: 'demi-diminué', intervals: [0, 3, 6, 10] },
  { suffix: 'aug', fr: 'augmenté', intervals: [0, 4, 8] }
];
const QUALITY_ALIASES: Record<string, string> = {
  '': '', M: '', maj: '', min: 'm', '-': 'm', mi: 'm', 'Δ': 'maj7', M7: 'maj7', 'Δ7': 'maj7', 'ma7': 'maj7',
  'min7': 'm7', '-7': 'm7', sus: 'sus4', '°': 'dim', o: 'dim', '°7': 'dim7', o7: 'dim7', 'ø': 'm7b5',
  '+': 'aug', '#5': 'aug', 'add2': 'add9', '2': 'sus2', '4': 'sus4'
};

export interface ParsedChord {
  root: string;
  quality: Quality;
  bass?: string;
  name: string; // nom normalisé, ex. "Bbm7"
}

export function parseChord(raw: string): ParsedChord | null {
  const m = /^\s*([A-G])([#b♯♭]?)([^/\s]*)(?:\/([A-G][#b♯♭]?))?\s*$/.exec(raw);
  if (!m) return null;
  const acc = m[2].replace('♯', '#').replace('♭', 'b');
  const root = m[1] + acc;
  if (!(root in PC)) return null;
  let q = m[3];
  if (q in QUALITY_ALIASES) q = QUALITY_ALIASES[q];
  const quality = QUALITIES.find((x) => x.suffix === q);
  if (!quality) return null;
  const bass = m[4]?.replace('♯', '#').replace('♭', 'b');
  return { root, quality, bass, name: root + quality.suffix + (bass ? '/' + bass : '') };
}

export function chordFrName(name: string): string {
  const p = parseChord(name);
  if (!p) return name;
  const base = `${frNote(p.root)} ${p.quality.fr}`;
  return p.bass ? `${base}, basse ${frNote(p.bass)}` : base;
}

// ── Transposition ───────────────────────────────────────────────────
const FLAT_KEYS = new Set([1, 3, 5, 8, 10]);
export function transposeNote(note: string, semis: number, preferFlat = false): string {
  const pc = (PC[note] + semis + 1200) % 12;
  const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][pc];
  const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][pc];
  if (sharp === flat) return sharp;
  // Choix lisible pour le ukulélé : Bb, Eb, Ab, mais F# et C#.
  if (preferFlat) return flat;
  return pc === 6 || pc === 1 ? sharp : flat;
}
export function transposeChord(name: string, semis: number): string {
  if (!semis) return name;
  const p = parseChord(name);
  if (!p) return name;
  const flat = FLAT_KEYS.has((PC[p.root] + semis + 1200) % 12) && p.root.includes('b');
  const root = transposeNote(p.root, semis, flat);
  const bass = p.bass ? transposeNote(p.bass, semis) : '';
  return root + p.quality.suffix + (bass ? '/' + bass : '');
}

// ── Doigtés ─────────────────────────────────────────────────────────
export interface Shape {
  frets: number[]; // -1 = étouffée, 0 = à vide
  fingers: number[]; // 0 = aucun doigt
  barre?: { fret: number; from: number; to: number; finger: number };
  baseFret: number; // case affichée en haut du diagramme
}

/** Doigtés de référence, tels qu'on les enseigne (cordes G C E A). */
const BOOK: Record<string, [string, string]> = {
  C: ['0003', '0003'], Cm: ['0333', '0111'], C7: ['0001', '0001'], Cmaj7: ['0002', '0002'], Cm7: ['3333', '1111'],
  C6: ['0000', '0000'], Csus2: ['0233', '0134'], Csus4: ['0013', '0013'], Cadd9: ['0203', '0103'], Caug: ['1003', '1004'],
  'C#': ['1114', '1114'], 'C#m': ['1104', '1204'], 'C#7': ['1112', '1112'],
  D: ['2220', '1230'], Dm: ['2210', '2310'], D7: ['2223', '1112'], Dm7: ['2213', '2314'], Dmaj7: ['2224', '1113'],
  Dsus4: ['0230', '0120'], Dsus2: ['2200', '1200'], D6: ['2222', '1111'],
  Eb: ['0331', '0341'], Ebm: ['3321', '3421'], Eb7: ['3334', '1112'],
  E: ['1402', '1402'], Em: ['0432', '0321'], E7: ['1202', '1203'], Em7: ['0202', '0102'], Emaj7: ['1302', '1302'],
  Esus4: ['2402', '1402'],
  F: ['2010', '2010'], Fm: ['1013', '1024'], F7: ['2313', '2314'], Fmaj7: ['2413', '2413'], F6: ['2213', '2314'],
  'F#': ['3121', '3121'], 'F#m': ['2120', '2130'], 'F#7': ['3424', '1213'],
  G: ['0232', '0132'], Gm: ['0231', '0231'], G7: ['0212', '0213'], Gmaj7: ['0222', '0123'], Gm7: ['0211', '0211'],
  G6: ['0202', '0102'], Gsus4: ['0233', '0123'], Gsus2: ['0230', '0130'],
  Ab: ['5343', '3121'], Abm: ['4342', '3241'], Ab7: ['1323', '1324'],
  A: ['2100', '2100'], Am: ['2000', '2000'], A7: ['0100', '0100'], Am7: ['0000', '0000'], Amaj7: ['1100', '1200'],
  Asus4: ['2200', '1200'], Asus2: ['2452', '1341'], A6: ['2424', '1314'],
  Bb: ['3211', '3211'], Bbm: ['3111', '3111'], Bb7: ['1211', '1211'], Bbmaj7: ['3210', '3210'],
  B: ['4322', '3211'], Bm: ['4222', '3111'], B7: ['2322', '1211'], Bm7: ['2222', '1111']
};

function finishShape(frets: number[], fingers: number[]): Shape {
  const fretted = frets.filter((f) => f > 0);
  const max = fretted.length ? Math.max(...fretted) : 0;
  const min = fretted.length ? Math.min(...fretted) : 0;
  const baseFret = max > 4 ? min : 1;
  let barre: Shape['barre'];
  for (let f = 1; f <= 4; f++) {
    const idx = fingers.map((x, i) => (x === f ? i : -1)).filter((i) => i >= 0);
    if (idx.length >= 2) {
      const fr = frets[idx[0]];
      if (idx.every((i) => frets[i] === fr)) {
        barre = { fret: fr, from: Math.min(...idx), to: Math.max(...idx), finger: f };
        break;
      }
    }
  }
  return { frets, fingers, barre, baseFret };
}

function assignFingers(frets: number[]): number[] | null {
  const fingers = [0, 0, 0, 0];
  const pressed = frets.map((f, i) => ({ f, i })).filter((x) => x.f > 0);
  if (!pressed.length) return fingers;
  const minF = Math.min(...pressed.map((x) => x.f));
  const atMin = pressed.filter((x) => x.f === minF);
  let next = 1;
  let rest = pressed;
  if (atMin.length >= 2 && pressed.length > 3) {
    const lo = Math.min(...atMin.map((x) => x.i));
    const hi = Math.max(...atMin.map((x) => x.i));
    const ok = frets.slice(lo, hi + 1).every((f) => f >= minF);
    if (ok) {
      atMin.forEach((x) => (fingers[x.i] = 1));
      rest = pressed.filter((x) => x.f !== minF);
      next = 2;
    }
  }
  rest.sort((a, b) => a.f - b.f || a.i - b.i);
  for (const x of rest) {
    const finger = Math.max(next, x.f - minF + 1);
    if (finger > 4) return null;
    fingers[x.i] = finger;
    next = finger + 1;
  }
  return fingers;
}

const shapeCache = new Map<string, Shape | null>();

/** Trouve un doigté jouable : celui du livre s'il existe, sinon une recherche sur le manche. */
export function chordShape(name: string): Shape | null {
  const p = parseChord(name);
  if (!p) return null;
  const key = p.root + p.quality.suffix;
  if (shapeCache.has(key)) return shapeCache.get(key)!;
  const enh = transposeNote(p.root, 0, true) + p.quality.suffix;
  const enh2 = transposeNote(p.root, 0, false) + p.quality.suffix;
  const book = BOOK[key] ?? BOOK[enh] ?? BOOK[enh2];
  let shape: Shape | null = null;
  if (book) {
    shape = finishShape(book[0].split('').map(Number), book[1].split('').map(Number));
  } else {
    shape = searchShape(PC[p.root], p.quality);
  }
  shapeCache.set(key, shape);
  return shape;
}

function searchShape(rootPc: number, q: Quality): Shape | null {
  const pcs = q.intervals.map((i) => (rootPc + i) % 12);
  const required = q.intervals.filter((i) => !(q.optional ?? []).includes(i)).map((i) => (rootPc + i) % 12);
  const options = STRINGS.map((s) => {
    const list: number[] = [];
    for (let f = 0; f <= 10; f++) if (pcs.includes((s.midi + f) % 12)) list.push(f);
    return list;
  });
  let best: { score: number; frets: number[]; fingers: number[] } | null = null;
  for (const a of options[0]) for (const b of options[1]) for (const c of options[2]) for (const d of options[3]) {
    const frets = [a, b, c, d];
    const sounding = new Set(frets.map((f, i) => (STRINGS[i].midi + f) % 12));
    if (!required.every((r) => sounding.has(r))) continue;
    const pressed = frets.filter((f) => f > 0);
    const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
    if (span > 3) continue;
    const fingers = assignFingers(frets);
    if (!fingers) continue;
    const top = pressed.length ? Math.max(...pressed) : 0;
    const score = pressed.reduce((s, f) => s + f, 0) + span * 2 + (top > 5 ? 6 : 0) + new Set(fingers.filter(Boolean)).size;
    if (!best || score < best.score) best = { score, frets, fingers };
  }
  return best ? finishShape(best.frets, best.fingers) : null;
}

/** Difficulté d'un doigté, de 1 (un doigt) à ~10 (barré haut sur le manche). */
export function shapeDifficulty(s: Shape | null): number {
  if (!s) return 12;
  const used = new Set(s.fingers.filter(Boolean)).size;
  const pressed = s.frets.filter((f) => f > 0);
  const top = pressed.length ? Math.max(...pressed) : 0;
  const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
  return used + (s.barre ? 2.5 : 0) + (top > 4 ? 2 : top > 3 ? 1 : 0) + span * 0.5 + (s.fingers.includes(4) ? 1 : 0);
}
export function chordDifficulty(name: string): number {
  return shapeDifficulty(chordShape(name));
}

/** Description accessible : « Do majeur : annulaire case 3 corde La ». */
export function shapeLabel(name: string, s: Shape | null, lefty = false): string {
  const fr = chordFrName(name);
  if (!s) return `${fr} : doigté introuvable`;
  const parts: string[] = [];
  if (s.barre) {
    parts.push(`barré ${FINGER_NAMES[s.barre.finger]} case ${s.barre.fret} des cordes ${STRINGS[s.barre.from].fr} à ${STRINGS[s.barre.to].fr}`);
  }
  s.frets.forEach((f, i) => {
    if (f > 0 && !(s.barre && s.fingers[i] === s.barre.finger && f === s.barre.fret)) {
      parts.push(`${FINGER_NAMES[s.fingers[i]] || 'un doigt'} case ${f} corde ${STRINGS[i].fr}`);
    }
  });
  const open = s.frets.map((f, i) => (f === 0 ? STRINGS[i].fr : '')).filter(Boolean);
  const muted = s.frets.map((f, i) => (f < 0 ? STRINGS[i].fr : '')).filter(Boolean);
  let out = `${fr} : ${parts.length ? parts.join(', ') : 'toutes les cordes à vide'}`;
  if (parts.length && open.length) out += `. À vide : ${open.join(', ')}`;
  if (muted.length) out += `. Étouffée : ${muted.join(', ')}`;
  if (lefty) out += '. Vue gaucher';
  return out + '.';
}

/** Hauteurs MIDI d'un accord joué avec ce doigté. */
export function shapeMidis(s: Shape, lowG = false): number[] {
  return s.frets.map((f, i) => (f < 0 ? -1 : stringMidi(i, lowG) + f)).filter((m) => m > 0);
}

/** Toutes les fondamentales et qualités, pour le dictionnaire. */
export const DICT_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export function allChords(): string[] {
  const out: string[] = [];
  for (const r of DICT_ROOTS) for (const q of QUALITIES) out.push(r + q.suffix);
  return out;
}

/** Accord du jour : stable pour une date donnée, pris dans les accords utiles. */
const DAILY = ['C', 'Am', 'F', 'G', 'G7', 'C7', 'Dm', 'Em', 'A', 'A7', 'D', 'E7', 'Bb', 'Fmaj7', 'Cmaj7', 'Am7', 'D7', 'Gm', 'Em7', 'Csus4'];
export function chordOfTheDay(d = new Date()): string {
  const start = new Date(d.getFullYear(), 0, 0).getTime();
  const day = Math.floor((d.getTime() - start) / 86400000);
  return DAILY[(day + d.getFullYear()) % DAILY.length];
}
