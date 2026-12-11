// Les accords d'un fichier Guitar Pro ou MusicXML, dans l'ordre où ils sonnent.
// 1. Les accords écrits dans le fichier (diagrammes ou noms au-dessus de la portée).
// 2. Sinon, des accords devinés à partir des notes jouées ensemble (à vérifier à l'oreille).
import type { model } from '@coderline/alphatab';
import { parseChord } from './theory';

export interface ChordEvent {
  tick: number; // position dans le morceau (960 = une noire)
  name: string;
  bar: number; // numéro de mesure, à partir de 1
}
export interface ChordTrack {
  events: ChordEvent[];
  source: 'file' | 'notes' | 'none';
}
export const QUARTER = 960;

const SHARP = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TEMPLATES: [string, number[]][] = [
  ['', [0, 4, 7]],
  ['m', [0, 3, 7]],
  ['7', [0, 4, 7, 10]],
  ['m7', [0, 3, 7, 10]],
  ['maj7', [0, 4, 7, 11]]
];

/** L'accord le plus probable pour un ensemble de notes (poids = durée), ou null. */
export function guessChord(weights: Map<number, number>, bass: number | null): string | null {
  let best: { name: string; score: number } | null = null;
  for (let root = 0; root < 12; root++) {
    for (const [q, iv] of TEMPLATES) {
      const pcs = iv.map((i) => (root + i) % 12);
      // La tierce et la quinte (ou la tierce seule, avec la fondamentale) doivent sonner.
      if (!weights.has(pcs[0]) || !weights.has(pcs[1])) continue;
      let score = 0;
      for (const [pc, w] of weights) score += pcs.includes(pc) ? w : -1.2 * w;
      if (!weights.has(pcs[2])) score -= 0.3;
      if (iv.length === 4 && !weights.has(pcs[3])) continue;
      if (iv.length === 4) score -= 0.15; // préférer l'accord simple à égalité
      if (bass === root) score += 0.4;
      if (!best || score > best.score) best = { name: SHARP[root] + q, score };
    }
  }
  return best && best.score > 0 ? best.name : null;
}

function written(beat: model.Beat): string | null {
  const c = beat.chord?.name?.trim();
  if (c) return c;
  const t = beat.text?.trim();
  if (t && parseChord(t)) return t;
  return null;
}

export function extractChords(score: model.Score): ChordTrack {
  // 1. Accords écrits
  const byTick = new Map<number, ChordEvent>();
  for (const track of score.tracks)
    for (const staff of track.staves)
      for (const bar of staff.bars)
        for (const voice of bar.voices)
          for (const beat of voice.beats) {
            const name = written(beat);
            if (!name) continue;
            const tick = beat.absolutePlaybackStart;
            if (!byTick.has(tick)) byTick.set(tick, { tick, name, bar: bar.index + 1 });
          }
  if (byTick.size) return { events: dedupe([...byTick.values()].sort((a, b) => a.tick - b.tick)), source: 'file' };

  // 2. Accords devinés, par demi-mesure
  const events: ChordEvent[] = [];
  for (const mb of score.masterBars) {
    const len = mb.calculateDuration();
    const halves = len >= QUARTER * 4 ? 2 : 1;
    for (let h = 0; h < halves; h++) {
      const from = mb.start + (len / halves) * h;
      const to = from + len / halves;
      const weights = new Map<number, number>();
      let bass: { midi: number; pc: number } | null = null;
      for (const track of score.tracks) {
        for (const staff of track.staves) {
          if (staff.isPercussion) continue;
          const bar = staff.bars[mb.index];
          if (!bar) continue;
          for (const voice of bar.voices)
            for (const beat of voice.beats) {
              const start = beat.absolutePlaybackStart;
              if (start < from || start >= to || beat.isRest) continue;
              for (const note of beat.notes) {
                const midi = note.realValue;
                const pc = ((midi % 12) + 12) % 12;
                weights.set(pc, (weights.get(pc) ?? 0) + beat.playbackDuration / QUARTER);
                if (!bass || midi < bass.midi) bass = { midi, pc };
              }
            }
        }
      }
      // Normaliser : chaque note compte au plus pour 1, pour qu'une mélodie ne domine pas.
      const total = [...weights.values()].reduce((a, b) => a + b, 0) || 1;
      for (const [pc, w] of weights) weights.set(pc, Math.min(1, (w / total) * weights.size));
      const name = weights.size >= 2 ? guessChord(weights, bass?.pc ?? null) : null;
      if (name) events.push({ tick: Math.round(from), name, bar: mb.index + 1 });
    }
  }
  return { events: dedupe(events), source: events.length ? 'notes' : 'none' };
}

function dedupe(list: ChordEvent[]): ChordEvent[] {
  return list.filter((e, i) => i === 0 || e.name !== list[i - 1].name);
}

/** L'index de l'accord qui sonne à cette position (-1 avant le premier). */
export function chordIndexAt(events: ChordEvent[], tick: number): number {
  let lo = 0, hi = events.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].tick <= tick) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
