// Théorie musicale pour le ukulélé et la guitare : notes, accords, doigtés, transposition.

export type Instrument = 'ukulele' | 'guitar';

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const FR_NOTE: Record<string, string> = {
  C: 'Do', 'C#': 'Do♯', Db: 'Ré♭', D: 'Ré', 'D#': 'Ré♯', Eb: 'Mi♭', E: 'Mi', F: 'Fa', 'F#': 'Fa♯', Gb: 'Sol♭',
  G: 'Sol', 'G#': 'Sol♯', Ab: 'La♭', A: 'La', 'A#': 'La♯', Bb: 'Si♭', B: 'Si', Cb: 'Do♭', 'E#': 'Mi♯', Fb: 'Fa♭', 'B#': 'Si♯'
};
const PC: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11
};

export interface StringDef {
  name: string; // nom court affiché sous le diagramme
  fr: string; // nom lu par les lecteurs d'écran
  midi: number;
  lowMidi?: number; // ukulélé : Sol grave
}

/** Cordes de la plus grave en position (côté menton) à la plus aiguë. */
export const TUNINGS: Record<Instrument, StringDef[]> = {
  ukulele: [
    { name: 'G', fr: 'Sol', midi: 67, lowMidi: 55 },
    { name: 'C', fr: 'Do', midi: 60 },
    { name: 'E', fr: 'Mi', midi: 64 },
    { name: 'A', fr: 'La', midi: 69 }
  ],
  guitar: [
    { name: 'E', fr: 'Mi grave', midi: 40 },
    { name: 'A', fr: 'La', midi: 45 },
    { name: 'D', fr: 'Ré', midi: 50 },
    { name: 'G', fr: 'Sol', midi: 55 },
    { name: 'B', fr: 'Si', midi: 59 },
    { name: 'e', fr: 'Mi aigu', midi: 64 }
  ]
};
export const INSTRUMENT_FR: Record<Instrument, string> = { ukulele: 'Ukulélé', guitar: 'Guitare' };
/** « au ukulélé » / « à la guitare » */
export const INSTRUMENT_AU: Record<Instrument, string> = { ukulele: 'au ukulélé', guitar: 'à la guitare' };
/** « le ukulélé » / « la guitare » */
export const INSTRUMENT_LE: Record<Instrument, string> = { ukulele: 'le ukulélé', guitar: 'la guitare' };

/** Compatibilité : les cordes du ukulélé. */
export const STRINGS = TUNINGS.ukulele;

export const FINGER_NAMES = ['', 'index', 'majeur', 'annulaire', 'auriculaire'] as const;

export function stringMidi(i: number, lowG = false, inst: Instrument = 'ukulele'): number {
  const s = TUNINGS[inst][i];
  return lowG && s.lowMidi ? s.lowMidi : s.midi;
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

/** Ukulélé (G C E A) : doigtés de référence, tels qu'on les enseigne. */
const UKE_BOOK: Record<string, [string, string]> = {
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

/** Guitare (E A D G B E) : x = corde étouffée. Barrés comptés avec l'index. */
const GUITAR_BOOK: Record<string, [string, string]> = {
  C: ['x32010', '032010'], C7: ['x32310', '032410'], Cmaj7: ['x32000', '032000'], Cadd9: ['x32033', '021034'],
  Csus4: ['x33011', '034011'], Cm: ['x35543', '013421'], 'C#m': ['x46654', '013421'],
  D: ['xx0232', '000132'], Dm: ['xx0231', '000231'], D7: ['xx0212', '000213'], Dmaj7: ['xx0222', '000111'],
  Dsus2: ['xx0230', '000130'], Dsus4: ['xx0233', '000134'], Dm7: ['xx0211', '000211'],
  E: ['022100', '023100'], Em: ['022000', '023000'], E7: ['020100', '020100'], Em7: ['020000', '020000'],
  Esus4: ['022200', '023400'], Eb: ['x68886', '013331'],
  F: ['133211', '134211'], Fm: ['133111', '134111'], F7: ['131211', '131211'], Fmaj7: ['xx3210', '003210'],
  'F#m': ['244222', '134111'], 'F#': ['244322', '134211'], 'F#7': ['242322', '131211'],
  G: ['320003', '210003'], G7: ['320001', '320001'], Gm: ['355333', '134111'], Gsus4: ['330013', '230014'],
  Ab: ['466544', '134211'], Abm: ['466444', '134111'],
  A: ['x02220', '001230'], Am: ['x02210', '002310'], A7: ['x02020', '002030'], Am7: ['x02010', '002010'],
  Amaj7: ['x02120', '002130'], Asus2: ['x02200', '001200'], Asus4: ['x02230', '001230'],
  Bb: ['x13331', '013331'], Bbm: ['x13321', '013421'], Bb7: ['x13131', '013141'],
  B: ['x24442', '013331'], Bm: ['x24432', '013421'], B7: ['x21202', '021304'], Bm7: ['x24232', '013141']
};

const BOOKS: Record<Instrument, Record<string, [string, string]>> = { ukulele: UKE_BOOK, guitar: GUITAR_BOOK };

function decode(s: string): number[] {
  return s.split('').map((c) => (c === 'x' ? -1 : Number(c)));
}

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
  const fingers = frets.map(() => 0);
  const pressed = frets.map((f, i) => ({ f, i })).filter((x) => x.f > 0);
  if (!pressed.length) return fingers;
  const minF = Math.min(...pressed.map((x) => x.f));
  const atMin = pressed.filter((x) => x.f === minF);
  let next = 1;
  let rest = pressed;
  const needBarre = pressed.length > 4 || (atMin.length >= 2 && pressed.length >= 4 && pressed.length === frets.filter((f) => f >= 0).length);
  if (atMin.length >= 2 && needBarre) {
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
export function chordShape(name: string, inst: Instrument = 'ukulele'): Shape | null {
  const p = parseChord(name);
  if (!p) return null;
  const key = p.root + p.quality.suffix;
  const cacheKey = inst + ':' + key;
  if (shapeCache.has(cacheKey)) return shapeCache.get(cacheKey)!;
  const book = BOOKS[inst];
  const enh = transposeNote(p.root, 0, true) + p.quality.suffix;
  const enh2 = transposeNote(p.root, 0, false) + p.quality.suffix;
  const entry = book[key] ?? book[enh] ?? book[enh2];
  let shape: Shape | null;
  if (entry) shape = finishShape(decode(entry[0]), decode(entry[1]));
  else shape = inst === 'guitar' ? searchGuitar(PC[p.root], p.quality) : searchUke(PC[p.root], p.quality);
  shapeCache.set(cacheKey, shape);
  return shape;
}

function searchUke(rootPc: number, q: Quality): Shape | null {
  const strings = TUNINGS.ukulele;
  const pcs = q.intervals.map((i) => (rootPc + i) % 12);
  const required = q.intervals.filter((i) => !(q.optional ?? []).includes(i)).map((i) => (rootPc + i) % 12);
  const options = strings.map((s) => {
    const list: number[] = [];
    for (let f = 0; f <= 10; f++) if (pcs.includes((s.midi + f) % 12)) list.push(f);
    return list;
  });
  let best: { score: number; frets: number[]; fingers: number[] } | null = null;
  for (const a of options[0]) for (const b of options[1]) for (const c of options[2]) for (const d of options[3]) {
    const frets = [a, b, c, d];
    const sounding = new Set(frets.map((f, i) => (strings[i].midi + f) % 12));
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

/**
 * Guitare : on cherche position par position (fenêtre de 4 cases), la basse doit être la fondamentale,
 * les cordes étouffées seulement du côté grave, au moins 4 cordes jouées.
 */
function searchGuitar(rootPc: number, q: Quality): Shape | null {
  const strings = TUNINGS.guitar;
  const pcs = q.intervals.map((i) => (rootPc + i) % 12);
  const required = q.intervals.filter((i) => !(q.optional ?? []).includes(i)).map((i) => (rootPc + i) % 12);
  let best: { score: number; frets: number[]; fingers: number[] } | null = null;
  for (let pos = 1; pos <= 9; pos++) {
    const options = strings.map((s) => {
      const list: number[] = [-1];
      if (pcs.includes(s.midi % 12)) list.push(0);
      for (let f = pos; f <= pos + 3; f++) if (pcs.includes((s.midi + f) % 12)) list.push(f);
      return list;
    });
    const frets = [0, 0, 0, 0, 0, 0];
    const walk = (i: number) => {
      if (i === 6) {
        const firstPlayed = frets.findIndex((f) => f >= 0);
        if (firstPlayed < 0 || firstPlayed > 2) return;
        if (frets.slice(firstPlayed).some((f) => f < 0)) return; // pas d'étouffée au milieu
        if ((strings[firstPlayed].midi + frets[firstPlayed]) % 12 !== rootPc) return; // basse = fondamentale
        const sounding = new Set(frets.map((f, k) => (f < 0 ? -1 : (strings[k].midi + f) % 12)));
        if (!required.every((r) => sounding.has(r))) return;
        const fingers = assignFingers(frets);
        if (!fingers) return;
        const pressed = frets.filter((f) => f > 0);
        const top = pressed.length ? Math.max(...pressed) : 0;
        const used = new Set(fingers.filter(Boolean)).size;
        const isBarre = fingers.filter((f) => f === 1).length > 1;
        const score = pos * 1.2 + top * 0.4 + used + (isBarre ? 2 : 0) + firstPlayed * 0.8 - frets.filter((f) => f === 0).length * 0.3;
        if (!best || score < best.score) best = { score, frets: [...frets], fingers };
        return;
      }
      for (const f of options[i]) {
        frets[i] = f;
        walk(i + 1);
      }
    };
    walk(0);
  }
  return best ? finishShape((best as { frets: number[] }).frets, (best as { fingers: number[] }).fingers) : null;
}

/** Difficulté d'un doigté, de 1 (un doigt) à ~10 (barré haut sur le manche). */
export function shapeDifficulty(s: Shape | null): number {
  if (!s) return 12;
  const used = new Set(s.fingers.filter(Boolean)).size;
  const pressed = s.frets.filter((f) => f > 0);
  const top = pressed.length ? Math.max(...pressed) : 0;
  const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
  const bigBarre = s.barre && s.barre.to - s.barre.from >= 4;
  return used + (s.barre ? (bigBarre ? 4 : 2.5) : 0) + (top > 4 ? 2 : top > 3 ? 1 : 0) + span * 0.5 + (s.fingers.includes(4) ? 1 : 0);
}
export function chordDifficulty(name: string, inst: Instrument = 'ukulele'): number {
  return shapeDifficulty(chordShape(name, inst));
}

/** Description accessible : « Do majeur : annulaire case 3 corde La ». */
export function shapeLabel(name: string, s: Shape | null, lefty = false, inst: Instrument = 'ukulele'): string {
  const strings = TUNINGS[inst];
  const fr = chordFrName(name);
  if (!s) return `${fr} : doigté introuvable`;
  const parts: string[] = [];
  if (s.barre) {
    parts.push(`barré ${FINGER_NAMES[s.barre.finger]} case ${s.barre.fret} des cordes ${strings[s.barre.from].fr} à ${strings[s.barre.to].fr}`);
  }
  s.frets.forEach((f, i) => {
    if (f > 0 && !(s.barre && s.fingers[i] === s.barre.finger && f === s.barre.fret)) {
      parts.push(`${FINGER_NAMES[s.fingers[i]] || 'un doigt'} case ${f} corde ${strings[i].fr}`);
    }
  });
  const open = s.frets.map((f, i) => (f === 0 ? strings[i].fr : '')).filter(Boolean);
  const muted = s.frets.map((f, i) => (f < 0 ? strings[i].fr : '')).filter(Boolean);
  let out = `${fr} : ${parts.length ? parts.join(', ') : 'toutes les cordes à vide'}`;
  if (parts.length && open.length) out += `. À vide : ${open.join(', ')}`;
  if (muted.length) out += `. Ne pas jouer : ${muted.join(', ')}`;
  if (lefty) out += '. Vue gaucher';
  return out + '.';
}

/** Hauteurs MIDI d'un accord joué avec ce doigté. */
export function shapeMidis(s: Shape, lowG = false, inst: Instrument = 'ukulele'): number[] {
  return s.frets.map((f, i) => (f < 0 ? -1 : stringMidi(i, lowG, inst) + f)).filter((m) => m > 0);
}

/** Toutes les fondamentales et qualités, pour le dictionnaire. */
export const DICT_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export function allChords(): string[] {
  const out: string[] = [];
  for (const r of DICT_ROOTS) for (const q of QUALITIES) out.push(r + q.suffix);
  return out;
}

/** Accord du jour : stable pour une date donnée, pris dans les accords utiles à l'instrument. */
const DAILY: Record<Instrument, string[]> = {
  ukulele: ['C', 'Am', 'F', 'G', 'G7', 'C7', 'Dm', 'Em', 'A', 'A7', 'D', 'E7', 'Bb', 'Fmaj7', 'Cmaj7', 'Am7', 'D7', 'Gm', 'Em7', 'Csus4'],
  guitar: ['E', 'Em', 'A', 'Am', 'D', 'Dm', 'G', 'C', 'E7', 'A7', 'D7', 'G7', 'Cmaj7', 'Fmaj7', 'Asus2', 'Dsus4', 'B7', 'Am7', 'F', 'Bm']
};
export function chordOfTheDay(inst: Instrument = 'ukulele', d = new Date()): string {
  const start = new Date(d.getFullYear(), 0, 0).getTime();
  const day = Math.floor((d.getTime() - start) / 86400000);
  const list = DAILY[inst];
  return list[(day + d.getFullYear()) % list.length];
}
