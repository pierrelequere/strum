// Les cours de Koa : des leçons courtes, à écouter et à jouer, pour l'ukulélé et la guitare.
// Positions : cordes dans l'ordre de Koa (ukulélé G C E A ; guitare Mi grave → Mi aigu), case 0 = à vide.
import { writable, get } from 'svelte/store';
import { kvGet, kvSet } from './db';
import type { Instrument } from './theory';

export type Pos = [string: number, fret: number];
export type Block =
  | { type: 'text'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'tip'; text: string }
  | { type: 'chords'; chords: string[] | Record<Instrument, string[]> }
  | { type: 'scale'; name: string; root: string; positions: Record<Instrument, Pos[]>; note?: string }
  | { type: 'progression'; bars: string[] | Record<Instrument, string[]>; bpm: number; swing?: boolean; strum?: 'pop' | 'rock' | 'shuffle'; label?: string }
  | { type: 'tab'; title: string; tab: Record<Instrument, string>; note?: string };

export interface Lesson { id: string; title: string; blocks: Block[] }
export interface Course { id: string; title: string; level: string; intro: string; lessons: Lesson[] }

export const COURSES: Course[] = [
  {
    id: 'gammes',
    title: 'Les gammes',
    level: 'Après les bases',
    intro: 'Une gamme, c’est une échelle de notes qui vont bien ensemble. Avec deux gammes, tu peux jouer des mélodies et improviser sur presque tout.',
    lessons: [
      {
        id: 'majeure',
        title: 'La gamme majeure (Do majeur)',
        blocks: [
          { type: 'text', text: 'La gamme la plus connue : Do, Ré, Mi, Fa, Sol, La, Si, Do. C’est le « do ré mi » de l’école. Elle sonne joyeuse et stable.' },
          { type: 'text', text: 'Sa recette, en écarts entre les notes : ton, ton, demi-ton, ton, ton, ton, demi-ton. Un ton = 2 cases, un demi-ton = 1 case. Cette recette marche à partir de n’importe quelle note.' },
          {
            type: 'scale', name: 'Do majeur', root: 'C',
            positions: {
              ukulele: [[1, 0], [1, 2], [2, 0], [2, 1], [2, 3], [3, 0], [3, 2], [3, 3]],
              guitar: [[1, 3], [2, 0], [2, 2], [2, 3], [3, 0], [3, 2], [4, 0], [4, 1]]
            }
          },
          { type: 'tip', text: 'Joue-la lentement, une note par temps, en montant puis en descendant. Dis le nom de chaque note à voix haute : c’est comme ça qu’on apprend le manche.' }
        ]
      },
      {
        id: 'pentatonique',
        title: 'La pentatonique mineure (La mineur)',
        blocks: [
          { type: 'text', text: 'Cinq notes seulement : La, Do, Ré, Mi, Sol. C’est la gamme du rock, du blues et de la pop. Avantage énorme : avec elle, il n’y a presque pas de « fausse note ».' },
          {
            type: 'scale', name: 'La mineur pentatonique', root: 'A',
            positions: {
              ukulele: [[1, 0], [1, 2], [2, 0], [2, 3], [3, 0], [3, 3], [3, 5]],
              guitar: [[0, 5], [0, 8], [1, 5], [1, 7], [2, 5], [2, 7], [3, 5], [3, 7], [4, 5], [4, 8], [5, 5], [5, 8]]
            },
            note: 'À la guitare, c’est la fameuse « boîte » de la 5ᵉ case : retiens sa forme, elle se déplace telle quelle pour changer de tonalité.'
          },
          { type: 'tip', text: 'Les notes La (la fondamentale, en couleur) sont tes « maisons » : finis tes phrases dessus, ça sonne conclu.' }
        ]
      },
      {
        id: 'blues',
        title: 'La gamme blues',
        blocks: [
          { type: 'text', text: 'C’est la pentatonique mineure avec une note en plus, la « blue note » : Mi bémol en La. Elle donne ce son un peu tordu, plaintif, typique du blues.' },
          {
            type: 'scale', name: 'La blues', root: 'A',
            positions: {
              ukulele: [[1, 0], [1, 2], [1, 3], [2, 0], [2, 3], [3, 0], [3, 3], [3, 5]],
              guitar: [[0, 5], [0, 8], [1, 5], [1, 6], [1, 7], [2, 5], [2, 7], [3, 5], [3, 7], [3, 8], [4, 5], [4, 8], [5, 5], [5, 8]]
            }
          },
          { type: 'tip', text: 'Ne t’arrête pas sur la blue note : passe dessus en glissant vers la note d’à côté. Elle sert de passage, pas de point d’arrivée.' }
        ]
      },
      {
        id: 'improviser',
        title: 'Improviser pour la première fois',
        blocks: [
          { type: 'text', text: 'Lance la grille ci-dessous et joue des notes de la pentatonique de La mineur par-dessus, dans n’importe quel ordre. Tout ira bien.' },
          { type: 'progression', bars: ['Am', 'Am', 'Dm', 'Dm', 'Am', 'Am', 'E7', 'E7'], bpm: 80, strum: 'pop', label: 'Grille d’accompagnement en La mineur' },
          { type: 'list', items: ['Commence avec 3 notes seulement, et joue des phrases courtes.', 'Laisse des silences : une phrase, une respiration, une phrase.', 'Répète une même petite phrase deux fois : l’oreille adore ça.', 'Finis sur un La quand la grille revient au début.'] }
        ]
      }
    ]
  },
  {
    id: 'blues',
    title: 'Le blues',
    level: 'Après les bases',
    intro: 'Le blues tient en trois accords et douze mesures. C’est la base du rock, du jazz et de la pop : on le joue partout, et tout le monde peut faire le bœuf ensemble.',
    lessons: [
      {
        id: 'grille',
        title: 'La grille de blues en 12 mesures',
        blocks: [
          { type: 'text', text: 'Trois accords : celui de la tonalité (I), celui quatre notes au-dessus (IV) et celui cinq notes au-dessus (V). En La : La, Ré et Mi. Ils s’enchaînent toujours dans le même ordre, sur douze mesures, puis on recommence.' },
          { type: 'text', text: 'I I I I · IV IV I I · V IV I V. Compte les mesures à voix haute : « un, deux, trois, quatre… », et change d’accord au bon moment.' },
          { type: 'progression', bars: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'], bpm: 90, swing: true, strum: 'shuffle', label: 'Blues en La' },
          { type: 'tip', text: 'La dernière mesure (Mi7) s’appelle le « turnaround » : elle tire vers le début de la grille. Sans elle, le blues aurait l’air fini.' }
        ]
      },
      {
        id: 'septiemes',
        title: 'Les accords de septième',
        blocks: [
          { type: 'text', text: 'Au blues, on joue presque tout en septième : un accord majeur, plus une 4ᵉ note qui donne cette couleur un peu sale, en tension. La7, Ré7, Mi7 : les trois accords de la grille en La.' },
          { type: 'chords', chords: ['A7', 'D7', 'E7'] },
          { type: 'tip', text: 'Si un accord résiste, remplace-le d’abord par sa version simple (La, Ré, Mi). Ça marche aussi, avec moins de saveur.' }
        ]
      },
      {
        id: 'shuffle',
        title: 'Le shuffle, le rythme du blues',
        blocks: [
          { type: 'text', text: 'Le blues ne se joue pas avec des croches égales : la première est longue, la deuxième courte. « Daaa-da, daaa-da », comme un cœur qui bat ou un train qui roule. Ça s’appelle le shuffle (ou le swing).' },
          { type: 'progression', bars: ['A7', 'A7', 'A7', 'A7'], bpm: 85, swing: true, strum: 'shuffle', label: 'Écoute le balancement' },
          { type: 'tip', text: 'Tape du pied sur les temps et chante « daaa-da » sur chaque temps avant de jouer : si tu le chantes, tes mains le trouveront.' }
        ]
      },
      {
        id: 'boogie',
        title: 'Le riff de boogie',
        blocks: [
          { type: 'text', text: 'Au lieu de gratter des accords, on alterne deux notes graves pendant que l’autre doigt bouge : c’est le riff que tout le monde reconnaît (Chuck Berry, les Beatles, AC/DC…).' },
          {
            type: 'tab', title: 'Riff de boogie sur La (une mesure, en shuffle)',
            tab: {
              guitar: 'e |----------------|\nB |----------------|\nG |----------------|\nD |-2-2-4-4-2-2-4-4-|\nA |-0-0-0-0-0-0-0-0-|\nE |----------------|',
              ukulele: 'A |----------------|\nE |----------------|\nC |-4-4-6-6-4-4-6-6-|\nG |-2-2-2-2-2-2-2-2-|'
            },
            note: 'Même riff sur Ré et sur Mi : à la guitare, décale-le d’une corde ; au ukulélé, sur Ré : corde de Sol case 7, corde de Do cases 9 et 11 (ou garde les accords de septième).'
          }
        ]
      }
    ]
  },
  {
    id: 'rock',
    title: 'Le rock',
    level: 'Après les bases',
    intro: 'Du rythme, de l’énergie, trois ou quatre accords. Le rock vient du blues : tu vas retrouver les mêmes accords, joués plus droit et plus fort.',
    lessons: [
      {
        id: 'rythmique',
        title: 'La rythmique rock',
        blocks: [
          { type: 'text', text: 'Huit coups vers le bas par mesure, réguliers, en croches : « 1 et 2 et 3 et 4 et ». On appuie un peu plus fort sur 2 et 4, là où tombe la caisse claire de la batterie.' },
          { type: 'progression', bars: ['A', 'A', 'D', 'E'], bpm: 120, strum: 'rock', label: 'Huit coups vers le bas' },
          { type: 'tip', text: 'Garde le poignet souple et le bras détendu : c’est le poignet qui travaille. Si tu fatigues, ralentis plutôt que de crisper.' }
        ]
      },
      {
        id: 'power',
        title: 'Les accords de puissance',
        blocks: [
          { type: 'text', text: 'Le « power chord » ne garde que deux notes : la fondamentale et la quinte. Ni majeur, ni mineur : juste puissant. Il s’écrit avec un 5 : A5, D5, E5.' },
          {
            type: 'tab', title: 'A5, D5, E5 (deux mesures)',
            tab: {
              guitar: 'e |-------------|\nB |-------------|\nG |-------2-----|\nD |-2-2---0-----|\nA |-0-0-------2-|\nE |-----------0-|\n   A5     D5  E5',
              ukulele: 'A |--------------|\nE |--------------|\nC |-4-4---9---11-|\nG |-2-2---7---9--|\n   A5     D5  E5'
            },
            note: 'Ne gratte que les cordes jouées. À la guitare, la forme se déplace telle quelle sur tout le manche : un doigt sur la fondamentale, l’annulaire deux cases plus loin sur la corde suivante.'
          },
          { type: 'tip', text: 'Pour un son plus sec, pose le tranchant de la main droite sur les cordes près du chevalet en grattant : c’est l’« étouffé » (palm mute).' }
        ]
      },
      {
        id: 'grilles',
        title: 'Les grilles du rock',
        blocks: [
          { type: 'text', text: 'Deux grilles à connaître. La première, I–IV–V, vient tout droit du blues. La seconde, avec l’accord un ton en dessous de la tonalité (♭VII), sonne « rock classique » : on l’entend partout dans les années 60 et 70.' },
          { type: 'progression', bars: ['A', 'D', 'E', 'D'], bpm: 120, strum: 'rock', label: 'I – IV – V – IV en La' },
          { type: 'progression', bars: ['D', 'C', 'G', 'D'], bpm: 110, strum: 'rock', label: 'I – ♭VII – IV en Ré' },
          { type: 'chords', chords: ['A', 'D', 'E', 'C', 'G'] }
        ]
      },
      {
        id: 'premier-solo',
        title: 'Ton premier solo rock',
        blocks: [
          { type: 'text', text: 'Bonne nouvelle : la pentatonique de La mineur (cours « Les gammes ») marche sur une grille rock en La. Lance la grille et joue par-dessus.' },
          { type: 'progression', bars: ['A', 'A', 'D', 'D', 'A', 'A', 'E', 'D'], bpm: 110, strum: 'rock', label: 'Grille pour improviser' },
          { type: 'list', items: ['Joue la fondamentale (La) longtemps, en la faisant vibrer.', 'Monte deux notes, redescends : petite phrase.', 'Répète-la, change seulement la dernière note.', 'Termine sur La quand la grille revient au début.'] }
        ]
      }
    ]
  }
];

// ── Leçons terminées (sur l'appareil) ───────────────────────────────
export const lessonsDone = writable<string[]>([]);
let loaded = false;
kvGet<string[]>('lessons').then((l) => {
  if (Array.isArray(l)) lessonsDone.set(l);
  loaded = true;
});
lessonsDone.subscribe((l) => { if (loaded) void kvSet('lessons', l); });
export function toggleLesson(id: string): void {
  lessonsDone.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
}
export function markLesson(id: string): void {
  if (!get(lessonsDone).includes(id)) lessonsDone.update((l) => [...l, id]);
}
export const courseProgress = (c: Course, done: string[]) => c.lessons.filter((l) => done.includes(`${c.id}/${l.id}`)).length;

// ── Le parcours de l'accueil, de 1 à 7 ──────────────────────────────
export interface Step { n: number; title: string; text: string; href: string; done: (done: string[], songs: number) => boolean }
const all = (c: string) => (done: string[]) => {
  const course = COURSES.find((x) => x.id === c)!;
  return courseProgress(course, done) === course.lessons.length;
};
export const PATH: Step[] = [
  { n: 1, title: 'Ton instrument', text: 'Les cordes, la tenue, et l’accordage avant de jouer.', href: '/bases#instrument', done: (d) => d.includes('bases/instrument') },
  { n: 2, title: 'Notes et diagrammes', text: 'Do = C, les cases, lire un diagramme et une tablature.', href: '/bases#notes', done: (d) => d.includes('bases/notes') && d.includes('bases/lire') },
  { n: 3, title: 'Tes premiers accords', text: 'Majeur, mineur, septième, et passer de l’un à l’autre.', href: '/bases#accords', done: (d) => d.includes('bases/accords') && d.includes('bases/changer') },
  { n: 4, title: 'Le rythme', text: 'Le temps, la mesure, gratter vers le bas et vers le haut.', href: '/bases#rythme', done: (d) => d.includes('bases/rythme') },
  { n: 5, title: 'Ta première chanson', text: 'Deux ou trois accords, une vraie chanson, du début à la fin.', href: '/chansons', done: (_d, songs) => songs > 0 },
  { n: 6, title: 'Gammes et blues', text: 'La pentatonique, la grille de 12 mesures, le shuffle.', href: '/cours/blues', done: (d) => all('gammes')(d) || all('blues')(d) },
  { n: 7, title: 'Le rock', text: 'La rythmique rock, les power chords, ton premier solo.', href: '/cours/rock', done: all('rock') }
];
