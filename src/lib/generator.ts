// Générateur de grilles d'accords pour le Studio.
// Les enchaînements proposés sont des formules communes (I–V–vi–IV, blues, canon…) :
// elles appartiennent à tout le monde. Koa ne prétend jamais retrouver les accords d'une chanson précise.
import type { Instrument } from './theory';
import { emptyBar, newSection, type Composition, type Section, arpeggio } from './studio';

export type Mode = 'major' | 'minor';
export interface Key { name: string; root: number; mode: Mode; flats: boolean }

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const KEYS: Key[] = [
  { name: 'C', root: 0, mode: 'major', flats: false },
  { name: 'G', root: 7, mode: 'major', flats: false },
  { name: 'D', root: 2, mode: 'major', flats: false },
  { name: 'A', root: 9, mode: 'major', flats: false },
  { name: 'E', root: 4, mode: 'major', flats: false },
  { name: 'F', root: 5, mode: 'major', flats: true },
  { name: 'Bb', root: 10, mode: 'major', flats: true },
  { name: 'Am', root: 9, mode: 'minor', flats: false },
  { name: 'Em', root: 4, mode: 'minor', flats: false },
  { name: 'Bm', root: 11, mode: 'minor', flats: false },
  { name: 'Dm', root: 2, mode: 'minor', flats: true },
  { name: 'Gm', root: 7, mode: 'minor', flats: true }
];

/** Les tonalités les plus faciles sous les doigts, pour « Autre idée ». */
export const EASY_KEYS: Record<Instrument, string[]> = {
  ukulele: ['C', 'G', 'F', 'D', 'Am', 'Dm'],
  guitar: ['G', 'C', 'D', 'E', 'A', 'Em', 'Am']
};

// Degré → (demi-tons depuis la tonique, qualité)
const DEGREES: Record<string, [number, string]> = {
  I: [0, ''], ii: [2, 'm'], iii: [4, 'm'], IV: [5, ''], V: [7, ''], vi: [9, 'm'],
  I7: [0, '7'], IV7: [5, '7'], V7: [7, '7'],
  i: [0, 'm'], III: [3, ''], iv: [5, 'm'], v: [7, 'm'], VI: [8, ''], VII: [10, '']
};

export interface Preset {
  id: string;
  name: string;
  mode: Mode;
  verse: string[];
  chorus: string[];
  bridge: string[];
  /** Nombre de mesures d'une partie (8, ou 12 pour le blues). */
  bars: number;
}

export const PRESETS: Preset[] = [
  { id: 'pop', name: 'Pop (I–V–vi–IV)', mode: 'major', verse: ['I', 'V', 'vi', 'IV'], chorus: ['vi', 'IV', 'I', 'V'], bridge: ['ii', 'IV', 'vi', 'V'], bars: 8 },
  { id: 'doowop', name: 'Années 50 (I–vi–IV–V)', mode: 'major', verse: ['I', 'vi', 'IV', 'V'], chorus: ['IV', 'V', 'I', 'vi'], bridge: ['vi', 'iii', 'IV', 'V'], bars: 8 },
  { id: 'folk', name: 'Folk (I–IV–I–V)', mode: 'major', verse: ['I', 'IV', 'I', 'V'], chorus: ['IV', 'I', 'V', 'I'], bridge: ['vi', 'IV', 'V', 'V'], bars: 8 },
  { id: 'canon', name: 'Canon de Pachelbel', mode: 'major', verse: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'], chorus: ['IV', 'V', 'I', 'vi'], bridge: ['ii', 'V', 'I', 'vi'], bars: 8 },
  { id: 'blues', name: 'Blues 12 mesures', mode: 'major', verse: ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'], chorus: ['IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'I7'], bridge: ['IV7', 'IV7', 'I7', 'I7', 'V7', 'V7', 'I7', 'V7'], bars: 12 },
  { id: 'minpop', name: 'Pop mineure (i–VI–III–VII)', mode: 'minor', verse: ['i', 'VI', 'III', 'VII'], chorus: ['VI', 'VII', 'i', 'i'], bridge: ['iv', 'VI', 'V', 'V'], bars: 8 },
  { id: 'andalouse', name: 'Cadence andalouse (i–VII–VI–V)', mode: 'minor', verse: ['i', 'VII', 'VI', 'V'], chorus: ['VI', 'III', 'VII', 'i'], bridge: ['iv', 'i', 'V', 'V'], bars: 8 },
  { id: 'ballade', name: 'Ballade mineure (i–iv–VII–III)', mode: 'minor', verse: ['i', 'iv', 'VII', 'III'], chorus: ['VI', 'III', 'VII', 'i'], bridge: ['iv', 'v', 'VI', 'V'], bars: 8 }
];

export function chordFor(degree: string, key: Key): string {
  const [semi, q] = DEGREES[degree];
  const names = key.flats ? FLAT : SHARP;
  return names[(key.root + semi) % 12] + q;
}

/** La grille d'un enchaînement dans une tonalité, pour l'aperçu. */
export function preview(p: Preset, key: Key): string[] {
  return p.verse.map((d) => chordFor(d, key));
}

export type Rhythm = 'bar' | 'half' | 'two';
export type Structure = 'short' | 'full';
export type Accomp = 'chords' | 'arpeggio';

export interface GenOptions {
  key: Key;
  preset: Preset;
  rhythm: Rhythm;
  structure: Structure;
  accomp: Accomp;
}

/** Remplit une partie : l'enchaînement est répété jusqu'à la remplir, quatre mesures par ligne. */
function buildSection(c: Composition, label: string, chorus: boolean, degrees: string[], bars: number, o: GenOptions): Section {
  const chords = degrees.map((d) => chordFor(d, o.key));
  // Le blues garde une mesure par accord : c'est sa forme.
  const rhythm = o.preset.id === 'blues' ? 'bar' : o.rhythm;
  const total = rhythm === 'half' ? bars / 2 : bars;
  const out = newSection(c, label, chorus);
  out.rows = [];
  let k = 0;
  const next = () => chords[k++ % chords.length];
  for (let i = 0; i < total; i++) {
    if (i % 4 === 0) out.rows.push({ lyrics: '', bars: [] });
    const row = out.rows[out.rows.length - 1];
    if (rhythm === 'two') {
      const ch = chords[Math.floor(i / 2) % chords.length];
      row.bars.push(emptyBar(c, ch));
    } else {
      const b = emptyBar(c, next());
      if (rhythm === 'half') b.chord2 = next();
      row.bars.push(b);
    }
  }
  if (o.accomp === 'arpeggio') for (const r of out.rows) for (const b of r.bars) arpeggio(c, b);
  return out;
}

/** Remplace les parties de la composition par la grille générée. */
export function generate(c: Composition, o: GenOptions): void {
  const p = o.preset;
  const plan: [string, boolean, string[]][] =
    o.structure === 'short'
      ? [['Couplet', false, p.verse], ['Refrain', true, p.chorus]]
      : [
          ['Couplet 1', false, p.verse],
          ['Refrain', true, p.chorus],
          ['Couplet 2', false, p.verse],
          ['Refrain', true, p.chorus],
          ['Pont', false, p.bridge],
          ['Refrain', true, p.chorus]
        ];
  c.sections = plan.map(([label, chorus, degrees]) => buildSection(c, label, chorus, degrees, p.id === 'blues' && !chorus && label !== 'Pont' ? 12 : 8, o));
}

/** Une proposition au hasard, dans une tonalité facile pour l'instrument. */
export function randomOptions(inst: Instrument, rnd = Math.random): Pick<GenOptions, 'key' | 'preset'> {
  const keys = KEYS.filter((k) => EASY_KEYS[inst].includes(k.name));
  const key = keys[Math.floor(rnd() * keys.length)];
  const presets = PRESETS.filter((p) => p.mode === key.mode);
  return { key, preset: presets[Math.floor(rnd() * presets.length)] };
}
