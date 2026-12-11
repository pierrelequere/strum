// Convertit une composition du Studio en alphaTex, le format texte d'alphaTab
// (moteur open source de partitions et tablatures, licence MPL-2.0).
// En alphaTex, la corde 1 est la plus aiguë (la ligne du haut de la tablature).
import { parseChord, type Instrument } from './theory';
import { stepsPerBar, type Composition } from './studio';

const TUNING_TEX: Record<Instrument, (lowG: boolean) => string> = {
  ukulele: (lowG) => `A4 E4 C4 ${lowG ? 'G3' : 'G4'}`,
  guitar: () => 'E4 B3 G3 D3 A2 E2'
};

const q = (s: string) => '"' + s.replace(/["\\]/g, '') + '"';

export function compositionToTex(c: Composition, lowG = false): string {
  const n = c.instrument === 'guitar' ? 6 : 4;
  const steps = stepsPerBar(c);
  const half = Math.floor(c.beatsPerBar / 2) * 2;
  const head = [
    `\\title ${q(c.title || 'Sans titre')}`,
    c.author ? `\\artist ${q(c.author)}` : '',
    `\\tempo ${Math.max(30, Math.min(300, Math.round(c.tempo)))}`,
    '.',
    `\\track ${q(c.instrument === 'guitar' ? 'Guitare' : 'Ukulélé')}`,
    `\\staff {score tabs}`,
    `\\tuning (${TUNING_TEX[c.instrument](lowG)})`,
    `\\instrument ${c.instrument === 'guitar' ? 25 : 24}`,
    `\\ts ${c.beatsPerBar} 4`
  ].filter(Boolean);
  const bars: string[] = [];
  for (const s of c.sections) {
    let first = true;
    for (const r of s.rows) {
      for (const b of r.bars) {
        const beats: string[] = [];
        for (let i = 0; i < steps; i++) {
          const notes = b.tab[i]
            .map((f, k) => (f === null ? '' : `${f}.${n - k}`))
            .filter(Boolean);
          let props: string[] = [];
          const chord = i === 0 ? b.chord : i === half && b.chord2 ? b.chord2 : '';
          if (chord && parseChord(chord)) props.push(`ch ${q(chord)}`);
          const body = notes.length === 0 ? 'r' : notes.length === 1 ? notes[0] : `(${notes.join(' ')})`;
          beats.push(`${body}.8${props.length ? ` {${props.join(' ')}}` : ''}`);
        }
        const marker = first ? `\\section ${q(s.label || 'Partie')} ` : '';
        first = false;
        bars.push(marker + beats.join(' '));
      }
    }
  }
  return head.join('\n') + '\n' + bars.join(' |\n') + '\n';
}
