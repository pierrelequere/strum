// Lecture du format ChordPro et calcul de la difficulté d'une chanson.
//
// Convention de durée (extension compatible) : [C] dure une mesure ; [C:2] dure 2 temps.
// Directives reconnues : {title}/{t}, {subtitle}/{st}, {artist}, {key}, {tempo}, {time},
// {comment}/{c}, {start_of_chorus}/{soc}, {end_of_chorus}/{eoc}, {start_of_verse}/{sov},
// {end_of_verse}/{eov}, {x_strum: ↓ ↓↑ ↑↓↑}, {x_source: …}.
import { chordDifficulty, parseChord, transposeChord, type Instrument } from './theory';

export interface Segment {
  chord?: string;
  text: string;
  event?: number; // index dans song.events
}
export interface Line {
  kind: 'lyrics' | 'comment' | 'section' | 'blank';
  segments: Segment[];
  label?: string;
  chorus?: boolean;
}
export interface ChordEvent {
  chord: string;
  beats: number;
  start: number; // en temps depuis le début
  line: number;
}
export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string;
  tempo: number;
  beatsPerBar: number;
  strum: string;
  source: string;
  note: string;
  lines: Line[];
  events: ChordEvent[];
  chords: string[];
  totalBeats: number;
  builtIn: boolean;
  instrument: Instrument;
  baseTranspose: number; // transposition appliquée par défaut (guitare : tonalité plus facile)
  grid: boolean; // grille d'accords sans paroles ({x_grid: true})
  link: string; // lien d'écoute de la version officielle ({x_link})
  from: string; // chanson complétée à partir de cette grille ({x_from})
  level: Level;
}
export interface Level {
  score: number;
  label: 'Facile' | 'Moyen' | 'Costaud';
  rank: 1 | 2 | 3;
  chordCount: number;
  changesPerBar: number;
  rhythm: string;
}

export function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'chanson';
}

export function parseChordPro(source: string, builtIn = false, transpose = 0, instrument: Instrument = 'ukulele'): Song {
  const meta: Record<string, string> = {};
  const lines: Line[] = [];
  const events: ChordEvent[] = [];
  let inChorus = false;
  let beat = 0;

  // Les métadonnées d'abord : la mesure (time) sert à compter les durées.
  for (const raw of source.split(/\r?\n/)) {
    const d = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(raw);
    if (d) {
      const k = d[1].toLowerCase();
      const v = d[2] ?? '';
      if (['title', 't'].includes(k)) meta.title ??= v;
      else if (['subtitle', 'st', 'artist'].includes(k)) meta.artist ??= v;
      else if (['key', 'tempo', 'time', 'x_strum', 'x_source', 'x_note', 'x_grid', 'x_link', 'x_from'].includes(k)) meta[k] ??= v;
    }
  }
  const timeMatch = /^(\d+)\s*\/\s*(\d+)/.exec(meta.time ?? '');
  const beatsPerBar = timeMatch ? Math.max(1, Math.min(12, Number(timeMatch[1]))) : 4;

  for (const raw of source.split(/\r?\n/)) {
    const d = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(raw);
    if (d) {
      const k = d[1].toLowerCase();
      const v = (d[2] ?? '').trim();
      if (['comment', 'c', 'comment_italic', 'ci'].includes(k)) lines.push({ kind: 'comment', segments: [{ text: v }] });
      else if (['start_of_chorus', 'soc'].includes(k)) {
        inChorus = true;
        lines.push({ kind: 'section', segments: [], label: v || 'Refrain', chorus: true });
      } else if (['end_of_chorus', 'eoc'].includes(k)) inChorus = false;
      else if (['start_of_verse', 'sov'].includes(k)) lines.push({ kind: 'section', segments: [], label: v || 'Couplet' });
      continue;
    }
    if (/^\s*#/.test(raw)) continue; // commentaire de fichier
    if (!raw.trim()) {
      if (lines.length && lines[lines.length - 1].kind !== 'blank') lines.push({ kind: 'blank', segments: [] });
      continue;
    }
    const segments: Segment[] = [];
    const re = /\[([^\]]+)\]/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let pending: Segment | null = { text: '' };
    while ((m = re.exec(raw))) {
      pending.text += raw.slice(last, m.index);
      if (pending.text || pending.chord) segments.push(pending);
      const [nameRaw, durRaw] = m[1].split(':');
      const name = transposeChord(nameRaw.trim(), transpose);
      const beats = durRaw ? Math.max(0.5, Number(durRaw) || beatsPerBar) : beatsPerBar;
      const isChord = !!parseChord(name) || name === 'N.C.';
      if (isChord) {
        events.push({ chord: name, beats, start: beat, line: lines.length });
        beat += beats;
        pending = { chord: name, text: '', event: events.length - 1 };
      } else {
        pending = { text: `[${m[1]}]` };
      }
      last = m.index + m[0].length;
    }
    pending.text += raw.slice(last);
    if (pending.text || pending.chord) segments.push(pending);
    lines.push({ kind: 'lyrics', segments, chorus: inChorus });
  }
  while (lines.length && lines[lines.length - 1].kind === 'blank') lines.pop();

  const chords = [...new Set(events.map((e) => e.chord).filter((c) => c !== 'N.C.'))];
  const title = meta.title || 'Sans titre';
  const song: Song = {
    id: slug(title),
    title,
    artist: meta.artist ?? '',
    key: meta.key ? transposeChord(meta.key, transpose) : chords[0] ?? '',
    tempo: Math.max(30, Math.min(220, Number(meta.tempo) || 90)),
    beatsPerBar,
    strum: meta.x_strum ?? (beatsPerBar === 3 ? '↓ ↓↑ ↓↑' : '↓ ↓ ↑ ↑ ↓ ↑'),
    source,
    note: meta.x_note ?? '',
    lines,
    events,
    chords,
    totalBeats: beat,
    builtIn,
    instrument,
    baseTranspose: transpose,
    grid: /^(true|oui|1)$/i.test(meta.x_grid ?? ''),
    link: /^https:\/\//.test(meta.x_link ?? '') ? meta.x_link : '',
    from: meta.x_from ?? '',
    level: { score: 0, label: 'Facile', rank: 1, chordCount: 0, changesPerBar: 0, rhythm: '' }
  };
  song.level = songLevel(song);
  return song;
}

/** Difficulté : nombre d'accords, vitesse des changements, accord le plus dur, rythme. */
export function songLevel(song: Pick<Song, 'chords' | 'events' | 'tempo' | 'beatsPerBar' | 'totalBeats' | 'strum' | 'instrument'>): Level {
  const chordCount = song.chords.length;
  const bars = Math.max(1, song.totalBeats / song.beatsPerBar);
  const changes = song.events.filter((e, i) => i > 0 && e.chord !== song.events[i - 1].chord).length;
  const changesPerBar = changes / bars;
  const secondsPerChange = changes ? (song.totalBeats * 60) / song.tempo / changes : 99;
  const hardest = Math.max(0, ...song.chords.map((c) => chordDifficulty(c, song.instrument)));
  const strumHits = song.strum.replace(/[^↓↑]/g, '').length;
  const score =
    chordCount * 0.9 +
    hardest * 0.55 +
    (secondsPerChange < 2 ? 2 : secondsPerChange < 3 ? 1 : 0) +
    changesPerBar * 1.2 +
    (strumHits > 5 ? 0.8 : 0) +
    (song.beatsPerBar === 3 ? 0.4 : 0);
  const rank: 1 | 2 | 3 = score < 5.8 ? 1 : score < 8.4 ? 2 : 3;
  return {
    score: Math.round(score * 10) / 10,
    label: (['Facile', 'Moyen', 'Costaud'] as const)[rank - 1],
    rank,
    chordCount,
    changesPerBar: Math.round(changesPerBar * 100) / 100,
    rhythm: song.beatsPerBar === 3 ? 'à 3 temps' : 'à 4 temps'
  };
}

/** Coût de jeu d'une liste d'accords (le plus dur compte double). */
function cost(chords: string[], inst: Instrument): number {
  const d = chords.map((c) => chordDifficulty(c, inst));
  return d.reduce((a, b) => a + b, 0) + Math.max(0, ...d);
}

/** Cherche la transposition la plus facile à jouer (entre -5 et +6 demi-tons). */
export function easiestTranspose(song: Song, current = 0): { semis: number; gain: number } {
  const inst = song.instrument;
  const base = cost(song.chords.map((c) => transposeChord(c, current)), inst);
  let best = { semis: current, c: base };
  for (let s = -5; s <= 6; s++) {
    const c = cost(song.chords.map((x) => transposeChord(x, s)), inst);
    if (c < best.c - 0.5) best = { semis: s, c };
  }
  return { semis: best.semis, gain: Math.round((base - best.c) * 10) / 10 };
}


