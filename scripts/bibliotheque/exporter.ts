// Exporte les grilles (McGill Billboard, CC0 ; chansons du domaine public de Koa) et les doigtés
// pour le générateur de fichiers Guitar Pro (fabriquer_gp3.py).
// Usage : npx tsx scripts/bibliotheque/exporter.ts > /tmp/bibliotheque.json
import { readFileSync, readdirSync } from 'fs';
import { parseChordPro } from '../../src/lib/chordpro';
import { chordShape } from '../../src/lib/theory';

type Bars = string[];
interface Out { id: string; title: string; artist: string; year?: number; bpm: number; beats: number; sections: [string, Bars][]; pd?: boolean }
const songs: Out[] = [];

// 1. McGill Billboard Project (CC0)
const bb = JSON.parse(readFileSync('public/accords-billboard.json', 'utf8')) as { t: string; a: string; y?: number; bpm: number; m: string; s: [string, string[]][] }[];
bb.forEach((x, i) => songs.push({ id: 'bb-' + i, title: x.t, artist: x.a, year: x.y, bpm: x.bpm, beats: Number(x.m.split('/')[0]) || 4, sections: x.s }));

// 2. Chansons du domaine public de Koa (pas les grilles « g- », déjà couvertes par le catalogue)
for (const f of readdirSync('src/songs').filter((n) => /^\d/.test(n))) {
  const song = parseChordPro(readFileSync('src/songs/' + f, 'utf8'), true, 0, 'ukulele');
  const bpb = song.beatsPerBar || 4;
  // un accord par temps, puis des mesures
  const perBeat: string[] = [];
  for (const e of song.events) for (let k = 0; k < Math.round(e.beats); k++) perBeat.push(e.chord);
  // nom de partie de chaque temps
  const labelOfLine = (line: number) => {
    for (let l = line; l >= 0; l--) { const L = song.lines[l]; if (L?.kind === 'section' && L.label) return L.label; if (L?.chorus) return 'Refrain'; }
    return 'Couplet';
  };
  const labels: string[] = [];
  for (const e of song.events) for (let k = 0; k < Math.round(e.beats); k++) labels.push(labelOfLine(e.line));
  const sections: [string, Bars][] = [];
  for (let b = 0; b < perBeat.length; b += bpb) {
    const bar = perBeat.slice(b, b + bpb);
    const h = Math.ceil(bpb / 2);
    const c1 = bar[0], c2 = bar[h] ?? c1;
    const cell = c1 === c2 ? c1 : `${c1} ${c2}`;
    const lab = labels[b];
    if (!sections.length || sections[sections.length - 1][0] !== lab) sections.push([lab, []]);
    sections[sections.length - 1][1].push(cell);
  }
  songs.push({ id: 'dp-' + song.id, title: song.title, artist: song.artist || 'Traditionnel', bpm: song.tempo || 90, beats: bpb, sections, pd: true });
}

// Doigtés de tous les accords utilisés
const names = new Set<string>();
for (const s of songs) for (const [, bars] of s.sections) for (const b of bars) for (const c of b.split(' ')) names.add(c);
const shapes: Record<string, Record<string, { frets: number[]; base: number } | null>> = { ukulele: {}, guitar: {} };
for (const inst of ['ukulele', 'guitar'] as const) for (const n of names) {
  const s = chordShape(n, inst);
  shapes[inst][n] = s ? { frets: s.frets, base: s.baseFret } : null;
}
const missing = [...names].filter((n) => !shapes.ukulele[n] || !shapes.guitar[n]);
process.stdout.write(JSON.stringify({ songs, shapes, missing }));
