// Studio : composer ses propres chansons (accords, paroles, tablature) et les écouter.
// Une composition appartient à la personne qui l'écrit : elle peut l'afficher et la partager librement.
import { writable } from 'svelte/store';
import { kvGet, kvSet } from './db';
import { chordShape, parseChord, stringMidi, TUNINGS, type Instrument } from './theory';
import { placeChords } from './merge';

/** Une mesure : un accord (ou deux, le second à mi-mesure) et une grille de tablature. */
export interface Bar {
  chord: string;
  chord2: string; // '' si un seul accord
  /** tab[pas][corde] = case jouée, ou null. 8 pas par mesure à 4 temps (des croches). */
  tab: (number | null)[][];
}
export interface Row {
  lyrics: string;
  bars: Bar[];
}
export interface Section {
  id: string;
  label: string;
  chorus: boolean;
  rows: Row[];
}
export interface Composition {
  id: string;
  title: string;
  author: string;
  instrument: Instrument;
  tempo: number;
  beatsPerBar: number;
  sections: Section[];
  created: number;
  updated: number;
}

export const stepsPerBar = (c: Pick<Composition, 'beatsPerBar'>) => c.beatsPerBar * 2;
export const stringCount = (c: Pick<Composition, 'instrument'>) => TUNINGS[c.instrument].length;

const uid = () => Math.random().toString(36).slice(2, 9);

export function emptyBar(c: Pick<Composition, 'beatsPerBar' | 'instrument'>, chord = ''): Bar {
  return { chord, chord2: '', tab: Array.from({ length: stepsPerBar(c) }, () => Array(stringCount(c)).fill(null)) };
}
export function emptyRow(c: Pick<Composition, 'beatsPerBar' | 'instrument'>, chords: string[] = ['', '', '', '']): Row {
  return { lyrics: '', bars: chords.map((ch) => emptyBar(c, ch)) };
}
export function newSection(c: Pick<Composition, 'beatsPerBar' | 'instrument'>, label = 'Couplet', chorus = false): Section {
  return { id: uid(), label, chorus, rows: [emptyRow(c)] };
}
export function newComposition(instrument: Instrument): Composition {
  const base = { beatsPerBar: 4, instrument };
  const now = Date.now();
  return {
    id: 'c-' + uid(),
    title: 'Ma chanson',
    author: '',
    instrument,
    tempo: 90,
    beatsPerBar: 4,
    sections: [
      { ...newSection(base, 'Couplet'), rows: [emptyRow(base, ['C', 'G', 'Am', 'F'])] },
      { ...newSection(base, 'Refrain', true), rows: [emptyRow(base, ['F', 'G', 'C', 'C'])] }
    ],
    created: now,
    updated: now
  };
}

/** Adapte une composition quand on change d'instrument ou de mesure (la tablature est retaillée). */
export function reshape(c: Composition): Composition {
  const steps = stepsPerBar(c);
  const strings = stringCount(c);
  for (const s of c.sections)
    for (const r of s.rows)
      for (const b of r.bars) {
        b.tab = Array.from({ length: steps }, (_, i) => Array.from({ length: strings }, (_, k) => b.tab[i]?.[k] ?? null));
      }
  return c;
}

// ── Sauvegarde sur l'appareil ───────────────────────────────────────
export const compositions = writable<Composition[]>([]);
let loaded = false;
export const studioReady = kvGet<Composition[]>('studio').then((list) => {
  if (Array.isArray(list)) compositions.set(list);
  loaded = true;
});
compositions.subscribe((list) => {
  if (loaded) void kvSet('studio', list);
});
export function saveComposition(c: Composition): void {
  c.updated = Date.now();
  const copy: Composition = JSON.parse(JSON.stringify(c));
  compositions.update((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? copy : x)) : [copy, ...l]));
}
export function deleteComposition(id: string): void {
  compositions.update((l) => l.filter((x) => x.id !== id));
}

// ── Lecture : la chanson mise à plat, mesure après mesure ──────────
export interface FlatBar {
  section: number;
  row: number;
  bar: number;
  data: Bar;
}
export function flatten(c: Composition): FlatBar[] {
  const out: FlatBar[] = [];
  c.sections.forEach((s, si) => s.rows.forEach((r, ri) => r.bars.forEach((b, bi) => out.push({ section: si, row: ri, bar: bi, data: b }))));
  return out;
}
/** L'accord qui sonne à un temps donné de la mesure. */
export function chordAt(c: Composition, b: Bar, beat: number): string {
  const half = Math.floor(c.beatsPerBar / 2);
  return b.chord2 && beat >= half ? b.chord2 : b.chord;
}
export function noteMidi(c: Composition, string: number, fret: number, lowG: boolean): number {
  return stringMidi(string, lowG, c.instrument) + fret;
}

/** Remplit une mesure avec un arpège tiré de l'accord : basse, puis les cordes en montant et en redescendant. */
export function arpeggio(c: Composition, b: Bar): void {
  const steps = stepsPerBar(c);
  const fill = (from: number, to: number, name: string) => {
    const shape = chordShape(name, c.instrument);
    if (!shape) return;
    const played = shape.frets.map((f, i) => ({ f, i })).filter((x) => x.f >= 0);
    if (!played.length) return;
    const bass = played[0];
    const upper = played.slice(1);
    const cycle = upper.length > 1 ? [...upper, ...upper.slice(1, -1).reverse()] : upper;
    for (let s = from; s < to; s++) {
      b.tab[s] = Array(stringCount(c)).fill(null);
      const pick = s === from || !cycle.length ? bass : cycle[(s - from - 1) % cycle.length];
      b.tab[s][pick.i] = pick.f;
    }
  };
  const half = Math.floor(c.beatsPerBar / 2) * 2;
  if (b.chord2 && parseChord(b.chord2)) {
    if (parseChord(b.chord)) fill(0, half, b.chord);
    fill(half, steps, b.chord2);
  } else if (parseChord(b.chord)) fill(0, steps, b.chord);
}

// ── Exports ─────────────────────────────────────────────────────────
const clean = (s: string) => s.replace(/[{}[\]]/g, '').trim();

/** ChordPro : lisible par Koa et par la plupart des applis de partitions. */
export function toChordPro(c: Composition): string {
  const lines = [
    `{title: ${clean(c.title) || 'Sans titre'}}`,
    c.author ? `{artist: ${clean(c.author)}}` : '',
    `{tempo: ${c.tempo}}`,
    `{time: ${c.beatsPerBar}/4}`,
    `{x_from: studio:${c.id}}`
  ].filter(Boolean);
  const half = Math.floor(c.beatsPerBar / 2);
  for (const s of c.sections) {
    lines.push('');
    lines.push(s.chorus ? `{start_of_chorus: ${clean(s.label)}}` : `{start_of_verse: ${clean(s.label)}}`);
    for (const r of s.rows) {
      const chords: { name: string; beats: number }[] = [];
      for (const b of r.bars) {
        const a = parseChord(b.chord) ? b.chord : 'N.C.';
        if (b.chord2 && parseChord(b.chord2)) {
          chords.push({ name: a, beats: half }, { name: b.chord2, beats: c.beatsPerBar - half });
        } else chords.push({ name: a, beats: c.beatsPerBar });
      }
      // Les accords identiques qui se suivent sont regroupés (« [C:8] » plutôt que « [C] [C] »).
      const merged: { name: string; beats: number }[] = [];
      for (const ch of chords) {
        const last = merged[merged.length - 1];
        if (last && last.name === ch.name) last.beats += ch.beats;
        else merged.push({ ...ch });
      }
      const words = clean(r.lyrics).split(/\s+/).filter(Boolean);
      const placed = placeChords(merged, words);
      const mark = (x: { name: string; beats: number }) => `[${x.name}${x.beats !== c.beatsPerBar ? ':' + x.beats : ''}]`;
      const text = words.length
        ? words.map((w, i) => placed.filter((p) => p.at === i).map(mark).join('') + w).join(' ')
        : merged.map(mark).join(' ');
      lines.push(text);
    }
    if (s.chorus) lines.push('{end_of_chorus}');
  }
  return lines.join('\n') + '\n';
}

/** Tablature en texte, le format qu'on s'échange depuis toujours (corde aiguë en haut). */
export function toAsciiTab(c: Composition): string {
  const strings = TUNINGS[c.instrument];
  const out: string[] = [`${clean(c.title)}${c.author ? ' — ' + clean(c.author) : ''}`, `Tempo ${c.tempo} · ${c.beatsPerBar}/4 · ${c.instrument === 'guitar' ? 'guitare (E A D G B E)' : 'ukulélé (G C E A)'}`, ''];
  for (const s of c.sections) {
    out.push(`[${clean(s.label)}]`);
    for (const r of s.rows) {
      if (r.lyrics.trim()) out.push(r.lyrics.trim());
      let chordLine = '  ';
      const rows = strings.map((st) => st.name.padEnd(2, ' ').slice(0, 1) + '|');
      for (const b of r.bars) {
        let cl = '';
        b.tab.forEach((step, si) => {
          const cells = step.map((f) => (f === null ? '' : String(f)));
          const w = Math.max(2, ...cells.map((x) => x.length)) + 1;
          if (si === 0) cl += (b.chord || '').padEnd(w, ' ');
          else if (b.chord2 && si === Math.floor(c.beatsPerBar / 2) * 2) cl += b.chord2.padEnd(w, ' ');
          else cl += ' '.repeat(w);
          for (let k = 0; k < strings.length; k++) rows[k] += (cells[k] || '').padEnd(w, '-').replace(/^$/, '-');
        });
        chordLine += cl + ' ';
        for (let k = 0; k < strings.length; k++) rows[k] += '|';
      }
      out.push(chordLine.trimEnd());
      for (let k = strings.length - 1; k >= 0; k--) out.push(rows[k]);
      out.push('');
    }
  }
  return out.join('\n');
}
