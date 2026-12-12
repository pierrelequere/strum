// « Colle les accords » : à partir d'une page d'accords copiée (ou d'accords tapés à la main),
// Koa ne garde que les accords et les noms des parties. Les lignes de paroles sont jetées.
// La grille reste sur l'appareil, pour un usage personnel.
import { parseChord } from './theory';

const FR_ROOTS: [RegExp, string][] = [
  [/^do/i, 'C'], [/^r[ée]/i, 'D'], [/^mi/i, 'E'], [/^fa/i, 'F'], [/^sol/i, 'G'], [/^la/i, 'A'], [/^si/i, 'B']
];
const SECTIONS: [RegExp, string][] = [
  [/^(intro)/i, 'Intro'],
  [/^(couplet|verse|strophe)/i, 'Couplet'],
  [/^(pr[ée][- ]?refrain|pre[- ]?chorus)/i, 'Pré-refrain'],
  [/^(refrain|chorus)/i, 'Refrain'],
  [/^(pont|bridge)/i, 'Pont'],
  [/^(solo|instrumental|interlude)/i, 'Solo'],
  [/^(outro|fin|coda|ending)/i, 'Fin']
];

/** Un mot est-il un accord ? Notation anglaise (Am, F#7) ou française (Lam, Sol7, Ré). */
export function asChord(token: string): string | null {
  const t = token.replace(/^[([{]+|[)\]},.;:]+$/g, '').split('/')[0];
  if (!t) return null;
  const french = /^(Do|R[ée]|Re|Mi|Fa|Sol|La|Si)/.test(t);
  if (!french && /^[A-G]/.test(t) && parseChord(t)) return t;
  for (const [re, root] of FR_ROOTS) {
    const m = re.exec(t);
    if (!m || t[0] !== t[0].toUpperCase()) continue;
    let rest = t.slice(m[0].length);
    rest = rest.replace(/^#/, '#').replace(/^b(?=$|m|7|maj|sus|dim|aug|6|9)/, 'b');
    const name = root + rest.replace(/^-/, 'm');
    if (parseChord(name)) return name;
  }
  return null;
}

export interface PastedGrid {
  sections: { label: string; chords: string[] }[];
  count: number;
}

export function extractChords(text: string): PastedGrid {
  const sections: { label: string; chords: string[] }[] = [];
  let cur: { label: string; chords: string[] } | null = null;
  const section = (label: string) => {
    if (cur && !cur.chords.length) cur.label = label;
    else sections.push((cur = { label, chords: [] }));
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // Titre de partie : « [Refrain] », « Couplet 2 : », « Chorus »
    const head = line.replace(/^[[(]|[\])]:?$|:$/g, '').trim();
    const sec = SECTIONS.find(([re]) => re.test(head));
    // un en-tête de partie, pas un accord entre crochets comme « [C] » ou « [Am7] »
    const bracketChord = [...line.matchAll(/\[([^\]]+)\]/g)].some((m) => !!asChord(m[1]));
    if (sec && head.length <= 24 && !bracketChord) {
      section(sec[1]);
      // « Refrain : C G Am F » sur la même ligne
      const after = line.split(':').slice(1).join(':');
      if (!after.trim()) continue;
      addLine(after);
      continue;
    }
    addLine(line);
  }
  function addLine(line: string) {
    let chords: string[] = [];
    const bracketed = [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => asChord(m[1])).filter((c): c is string => !!c);
    if (bracketed.length) chords = bracketed; // ChordPro : on garde les accords, on jette le texte
    else {
      const tokens = line.split(/[\s|,]+/).filter((t) => t && !/^[-–/%.]+$/.test(t));
      const reps = tokens.filter((t) => /^\(?[x×]\d+\)?$/i.test(t));
      const words = tokens.filter((t) => !reps.includes(t));
      const found = words.map(asChord);
      const ok = found.filter(Boolean).length;
      if (!words.length || ok / words.length < 0.75) return; // une ligne de paroles
      chords = found.filter((c): c is string => !!c);
      const n = reps.length ? Number(reps[0].replace(/\D/g, '')) : 1;
      chords = Array.from({ length: Math.min(8, n) }, () => chords).flat();
    }
    if (!chords.length) return;
    if (!cur) sections.push((cur = { label: 'Couplet', chords: [] }));
    cur.chords.push(...chords);
  }
  const kept = sections.filter((s) => s.chords.length);
  return { sections: kept, count: kept.reduce((n, s) => n + s.chords.length, 0) };
}

/** La grille en ChordPro (sans paroles). `beats` : durée de chaque accord. */
export function pastedToChordPro(g: PastedGrid, title: string, artist: string, beats: number, tempo: number, from: string): string {
  const out = [
    `{title: ${title}}`,
    artist ? `{artist: ${artist}}` : '',
    `{tempo: ${tempo}}`,
    '{time: 4/4}',
    '{x_grid: true}',
    `{x_from: ${from}}`,
    '{x_note: Tes accords, gardés sur cet appareil. Koa n’a gardé aucune parole.}',
    ''
  ].filter((l, i) => l || i === 7);
  for (const s of g.sections) {
    const chorus = s.label === 'Refrain';
    out.push(chorus ? '{start_of_chorus}' : `{start_of_verse: ${s.label}}`);
    const per = Math.max(1, Math.round(16 / beats));
    for (let i = 0; i < s.chords.length; i += per) {
      out.push(s.chords.slice(i, i + per).map((c) => (beats === 4 ? `[${c}]` : `[${c}:${beats}]`)).join(' '));
    }
    if (chorus) out.push('{end_of_chorus}');
    out.push('');
  }
  return out.join('\n');
}
