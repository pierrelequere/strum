// Grilles d'accords du McGill Billboard Project : 739 chansons transcrites par des musicologues,
// publiées sous licence CC0 (domaine public). Seulement des accords et la structure, jamais de paroles.
// Burgoyne, Wild et Fujinaga, « An Expert Ground Truth Set for Audio Chord Recognition and Music Analysis », ISMIR 2011.
import { parseChordPro, easiestTranspose, type Song } from './chordpro';
import type { Instrument } from './theory';

export interface BBSong {
  t: string; // titre
  a: string; // artiste
  y?: number; // année du classement
  bpm: number;
  m: string; // mesure, ex. « 4/4 »
  k: string; // tonique
  s: [string, string[]][]; // parties : [nom, mesures] ; une mesure = « C » ou « C G »
}

let cache: Promise<BBSong[]> | null = null;
export function loadBillboard(): Promise<BBSong[]> {
  cache ??= fetch(import.meta.env.BASE_URL + 'accords-billboard.json')
    .then((r) => (r.ok ? (r.json() as Promise<BBSong[]>) : []))
    .catch(() => {
      cache = null;
      return [] as BBSong[];
    });
  return cache;
}

export const bbId = (i: number) => 'bb-' + i;

/** La grille au format ChordPro de Koa (sans paroles), quatre mesures par ligne. */
export function bbToChordPro(x: BBSong): string {
  const beats = Number(x.m.split('/')[0]) || 4;
  const first = Math.ceil(beats / 2);
  const q = encodeURIComponent(`${x.t} ${x.a}`).replace(/%20/g, '+');
  const out = [
    `{title: ${x.t}}`,
    `{artist: ${x.a}${x.y ? ` (${x.y})` : ''}}`,
    x.k ? `{key: ${x.k}}` : '',
    `{tempo: ${x.bpm}}`,
    `{time: ${x.m}}`,
    '{x_grid: true}',
    `{x_link: https://www.youtube.com/results?search_query=${q}}`,
    '{x_note: Grille transcrite par le McGill Billboard Project (licence CC0), simplifiée pour débuter. Écoute la chanson pour le rythme.}',
    ''
  ].filter((l, i) => l || i === 8);
  for (const [label, bars] of x.s) {
    const chorus = label === 'Refrain';
    out.push(chorus ? '{start_of_chorus}' : `{start_of_verse: ${label}}`);
    for (let i = 0; i < bars.length; i += 4) {
      out.push(
        bars
          .slice(i, i + 4)
          .map((b) => {
            const [c1, c2] = b.split(' ');
            return c2 ? `[${c1}:${first}] [${c2}:${beats - first}]` : `[${c1}]`;
          })
          .join(' ')
      );
    }
    if (chorus) out.push('{end_of_chorus}');
    out.push('');
  }
  return out.join('\n');
}

/** La chanson prête à jouer, dans la tonalité la plus facile pour l'instrument (l'originale reste à un clic). */
export async function bbSong(i: number, inst: Instrument): Promise<Song | null> {
  const list = await loadBillboard();
  const x = list[i];
  if (!x) return null;
  const source = bbToChordPro(x);
  const first = parseChordPro(source, true, 0, inst);
  const easy = easiestTranspose(first).semis;
  const song = easy ? parseChordPro(source, true, easy, inst) : first;
  return { ...song, id: bbId(i) };
}
