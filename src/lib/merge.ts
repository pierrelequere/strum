// « Tes paroles, nos accords » : Koa fournit une grille d'accords (non protégée),
// la personne colle ses paroles depuis une source légale, et Koa place les accords dessus.
// Le résultat est une chanson ChordPro enregistrée sur l'appareil seulement (IndexedDB),
// jamais envoyée ni partagée : c'est ce qui rend l'usage privé, donc légal.
import { parseChordPro, type Song } from './chordpro';

export interface GridChord {
  name: string;
  beats: number;
}
export interface GridLine {
  chords: GridChord[];
}
export interface GridSection {
  label: string;
  chorus: boolean;
  lines: GridLine[];
}

/** Découpe une grille en sections et en lignes d'accords, dans la tonalité d'origine. */
export function gridSections(grid: Song): GridSection[] {
  const song = parseChordPro(grid.source, true, 0, grid.instrument);
  const sections: GridSection[] = [];
  let current: GridSection | null = null;
  for (const line of song.lines) {
    if (line.kind === 'section') {
      current = { label: line.label ?? 'Couplet', chorus: !!line.chorus, lines: [] };
      sections.push(current);
      continue;
    }
    if (line.kind !== 'lyrics') continue;
    const chords = line.segments
      .filter((seg) => seg.event !== undefined)
      .map((seg) => ({ name: song.events[seg.event!].chord, beats: song.events[seg.event!].beats }));
    if (!chords.length) continue;
    if (!current) {
      current = { label: 'Début', chorus: false, lines: [] };
      sections.push(current);
    }
    current.lines.push({ chords });
  }
  return sections;
}

/** Une ligne en cours d'édition : des mots, et des accords posés sur l'un d'eux (at = -1 : sans mot). */
export interface DraftChord extends GridChord {
  at: number;
}
export interface DraftLine {
  words: string[];
  chords: DraftChord[];
  section?: { label: string; chorus: boolean };
}

/** Sépare les paroles collées en paragraphes (un par section), puis en lignes. */
export function splitLyrics(text: string): string[][] {
  return text
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((p) => p.length);
}

/**
 * Place les accords sur les mots : un accord tombe sur le mot qui correspond
 * à sa position dans la mesure (début de ligne = premier mot, milieu = mot du milieu…).
 */
export function placeChords(chords: GridChord[], words: string[]): DraftChord[] {
  const total = chords.reduce((a, c) => a + c.beats, 0) || 1;
  let start = 0;
  let prev = -1;
  return chords.map((c) => {
    let at = -1;
    if (words.length) {
      at = Math.min(words.length - 1, Math.floor((start / total) * words.length));
      if (at <= prev && prev + 1 < words.length) at = prev + 1; // pas deux accords sur le même mot si possible
      prev = Math.max(prev, at);
    }
    start += c.beats;
    return { ...c, at };
  });
}

/** Associe chaque paragraphe de paroles à une section de la grille, ligne par ligne. */
export function buildDraft(sections: GridSection[], lyrics: string): DraftLine[] {
  const paras = splitLyrics(lyrics);
  const out: DraftLine[] = [];
  sections.forEach((sec, i) => {
    const para = paras[i] ?? [];
    const n = Math.max(sec.lines.length, para.length);
    for (let j = 0; j < n; j++) {
      const words = (para[j] ?? '').split(/\s+/).filter(Boolean);
      const chords = sec.lines[j]?.chords ?? [];
      out.push({ words, chords: placeChords(chords, words), section: j === 0 ? { label: sec.label, chorus: sec.chorus } : undefined });
    }
  });
  // Paragraphes en trop : on les garde, sans accords, à la fin.
  for (const para of paras.slice(sections.length)) {
    para.forEach((l, j) => out.push({ words: l.split(/\s+/).filter(Boolean), chords: [], section: j === 0 ? { label: 'Suite', chorus: false } : undefined }));
  }
  return out;
}

const esc = (s: string) => s.replace(/[{}[\]]/g, '');

/** Écrit la chanson complétée au format ChordPro. */
export function draftToChordPro(grid: Song, draft: DraftLine[]): string {
  const g = parseChordPro(grid.source, true, 0, grid.instrument);
  const head = [
    `{title: ${g.title}}`,
    g.artist ? `{artist: ${g.artist}}` : '',
    g.key ? `{key: ${g.key}}` : '',
    `{tempo: ${g.tempo}}`,
    `{time: ${g.beatsPerBar}/4}`,
    `{x_strum: ${g.strum}}`,
    `{x_from: ${grid.id}}`,
    g.link ? `{x_link: ${g.link}}` : '',
    `{x_note: Avec tes paroles. Elles restent sur cet appareil.}`
  ].filter(Boolean);
  const body: string[] = [];
  let inChorus = false;
  const mark = (c: DraftChord) => `[${c.name}${c.beats !== g.beatsPerBar ? ':' + c.beats : ''}]`;
  for (const line of draft) {
    if (line.section) {
      if (inChorus) body.push('{end_of_chorus}');
      body.push('');
      if (line.section.chorus) {
        body.push(`{start_of_chorus: ${esc(line.section.label)}}`);
        inChorus = true;
      } else {
        body.push(`{start_of_verse: ${esc(line.section.label)}}`);
        inChorus = false;
      }
    }
    const loose = line.chords.filter((c) => c.at < 0 || c.at >= line.words.length);
    const parts = line.words.map((w, i) => line.chords.filter((c) => c.at === i).map(mark).join('') + esc(w));
    const text = [...loose.map(mark), ...parts].join(' ').trim();
    if (text) body.push(text);
  }
  if (inChorus) body.push('{end_of_chorus}');
  return [...head, ...body].join('\n') + '\n';
}
