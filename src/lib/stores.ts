// État partagé : réglages, progression, chansons. Sauvegardé dans IndexedDB.
import { writable, derived, get, type Writable } from 'svelte/store';
import { kvGet, kvSet, songsAll, songPut, songDelete, type StoredSong } from './db';
import { parseChordPro, easiestTranspose, type Song } from './chordpro';
import type { Instrument } from './theory';

export type ThemeName = 'carnet' | 'nuit' | 'plage';

export interface Prefs {
  instrument: Instrument;
  lefty: boolean;
  lowG: boolean;
  tempoPct: number; // tempo par défaut du lecteur (40 à 100)
  metronomeInPlayer: boolean;
  countIn: boolean;
  handView: boolean;
}
const DEFAULT_PREFS: Prefs = { instrument: 'ukulele', lefty: false, lowG: false, tempoPct: 70, metronomeInPlayer: true, countIn: true, handView: false };

/**
 * Progression. Les entrées guitare sont préfixées « g: » ; celles du ukulélé ne le sont pas
 * (les sauvegardes faites avant l'arrivée de la guitare restent valables).
 */
export interface Progress {
  knownChords: string[];
  knownSongs: string[];
  records: Record<string, number>;
  quizBest: number;
  findNoteBest: number;
}
const DEFAULT_PROGRESS: Progress = { knownChords: [], knownSongs: [], records: {}, quizBest: 0, findNoteBest: 0 };

function persisted<T extends object>(key: string, initial: T): Writable<T> & { ready: Promise<void> } {
  const store = writable<T>(initial);
  let loaded = false;
  const ready = kvGet<T>(key).then((v) => {
    if (v) store.set({ ...initial, ...v });
    loaded = true;
  });
  store.subscribe((v) => {
    if (loaded) void kvSet(key, v);
  });
  return Object.assign(store, { ready });
}

export const prefs = persisted<Prefs>('prefs', DEFAULT_PREFS);
export const progress = persisted<Progress>('progress', DEFAULT_PROGRESS);
export const instrument = derived(prefs, (p) => p.instrument);
export function setInstrument(i: Instrument): void {
  prefs.update((p) => ({ ...p, instrument: i }));
}

const key = (inst: Instrument, id: string) => (inst === 'guitar' ? 'g:' + id : id);
const strip = (inst: Instrument, list: string[]) =>
  inst === 'guitar' ? list.filter((x) => x.startsWith('g:')).map((x) => x.slice(2)) : list.filter((x) => !x.startsWith('g:'));

/** Accords et chansons connus pour l'instrument choisi. */
export const knownChords = derived([progress, instrument], ([p, i]) => new Set(strip(i, p.knownChords)));
export const knownSongs = derived([progress, instrument], ([p, i]) => new Set(strip(i, p.knownSongs)));
export const records = derived([progress, instrument], ([p, i]) => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.records)) {
    if (i === 'guitar' && k.startsWith('g:')) out[k.slice(2)] = v;
    if (i === 'ukulele' && !k.startsWith('g:')) out[k] = v;
  }
  return out;
});

// ── Thème : localStorage, pour l'appliquer avant le premier affichage ──
function initialTheme(): ThemeName {
  try {
    const saved = localStorage.getItem('koa-theme') as ThemeName | null;
    if (saved === 'carnet' || saved === 'nuit' || saved === 'plage') return saved;
  } catch {
    /* rien */
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'nuit' : 'carnet';
}
export const theme = writable<ThemeName>(initialTheme());
const THEME_COLORS: Record<ThemeName, string> = { carnet: '#F4EFE6', nuit: '#16130F', plage: '#E9DFC9' };
theme.subscribe((t) => {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[t]);
});
export function chooseTheme(t: ThemeName): void {
  theme.set(t);
  try {
    localStorage.setItem('koa-theme', t);
  } catch {
    /* rien */
  }
}

// ── Chansons : celles du livre + celles importées. Difficulté calculée pour chaque instrument. ──
const builtInSources = import.meta.glob('../songs/*.cho', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const sources = Object.keys(builtInSources).sort().map((k) => builtInSources[k]);
const BUILT_IN: Record<Instrument, Song[]> = {
  ukulele: sources.map((s) => parseChordPro(s, true, 0, 'ukulele')),
  // À la guitare, les chansons du livre démarrent dans la tonalité la plus simple (souvent sans barré).
  guitar: sources.map((s) => {
    const first = parseChordPro(s, true, 0, 'guitar');
    const easy = easiestTranspose(first).semis;
    return easy ? parseChordPro(s, true, easy, 'guitar') : first;
  })
};

const storedSongs = writable<StoredSong[]>([]);
export const songsReady = songsAll().then((list) => storedSongs.set(list.sort((a, b) => a.added - b.added)));
/** Morceaux temporaires : gardés en mémoire seulement, ils disparaissent quand on ferme Koa. */
const tempSongs = writable<StoredSong[]>([]);
export const allSongs = derived([storedSongs, tempSongs, instrument], ([stored, temp, i]) => [
  ...BUILT_IN[i],
  ...stored.map((s) => ({ ...parseChordPro(s.source, false, 0, i), id: s.id })),
  ...temp.map((s) => ({ ...parseChordPro(s.source, false, 0, i), id: s.id }))
]);
export const isTempSong = (id: string) => id.startsWith('temp-');
export function addTempSong(source: string): Song {
  const song = parseChordPro(source, false, 0, get(instrument));
  if (!song.events.length) throw new Error('Aucun accord trouvé.');
  const taken = new Set(get(allSongs).map((s) => s.id));
  let id = 'temp-' + song.id;
  let n = 2;
  while (taken.has(id)) id = `temp-${song.id}-${n++}`;
  tempSongs.update((l) => [...l, { id, source, added: Date.now() }]);
  return { ...song, id };
}
export function removeTempSong(id: string): void {
  tempSongs.update((l) => l.filter((x) => x.id !== id));
}
/** Les chansons enregistrées (pour la sauvegarde Google Drive). */
export function storedSongList(): StoredSong[] {
  return get(storedSongs);
}
export const storedSongsStore = { subscribe: storedSongs.subscribe };
/** Ajoute les chansons qui manquent (venues d'un autre appareil). */
export async function mergeStoredSongs(list: StoredSong[]): Promise<number> {
  const have = new Set(get(storedSongs).map((x) => x.id));
  const add = list.filter((x) => x && x.id && x.source && !have.has(x.id));
  for (const x of add) await songPut(x);
  if (add.length) storedSongs.update((l) => [...l, ...add].sort((a, b) => a.added - b.added));
  return add.length;
}

export async function importSong(source: string): Promise<Song> {
  const song = parseChordPro(source, false, 0, get(instrument));
  if (!song.events.length) throw new Error('Aucun accord trouvé. Les accords s’écrivent entre crochets : [C]Au clair…');
  const taken = new Set(get(allSongs).map((s) => s.id));
  let id = 'perso-' + song.id;
  let n = 2;
  while (taken.has(id)) id = `perso-${song.id}-${n++}`;
  const stored: StoredSong = { id, source, added: Date.now() };
  await songPut(stored);
  storedSongs.update((l) => [...l, stored]);
  return { ...song, id };
}
export async function removeSong(id: string): Promise<void> {
  await songDelete(id);
  storedSongs.update((l) => l.filter((s) => s.id !== id));
}

function toggleIn(list: string[], item: string, on?: boolean): string[] {
  const set = new Set(list);
  const want = on ?? !set.has(item);
  if (want) set.add(item);
  else set.delete(item);
  return [...set];
}
export function toggleKnownChord(name: string, on?: boolean): void {
  const i = get(instrument);
  progress.update((p) => ({ ...p, knownChords: toggleIn(p.knownChords, key(i, name), on) }));
}
export function toggleKnownSong(id: string, on?: boolean): void {
  const i = get(instrument);
  progress.update((p) => ({ ...p, knownSongs: toggleIn(p.knownSongs, key(i, id), on) }));
}
export function saveRecord(pair: string, value: number): boolean {
  const k = key(get(instrument), pair);
  let better = false;
  progress.update((p) => {
    if ((p.records[k] ?? 0) < value) {
      better = true;
      return { ...p, records: { ...p.records, [k]: value } };
    }
    return p;
  });
  return better;
}

/** Chemin de progression : les chansons du livre, de la plus facile à la plus dure, pour l'instrument choisi. */
export const pathOrder = derived(instrument, (i) => BUILT_IN[i].filter((s) => !s.grid).sort((a, b) => a.level.score - b.level.score));
export const unlocked = derived([pathOrder, knownSongs], ([order, known]) => {
  const open = new Set<string>();
  for (const s of order) {
    open.add(s.id);
    if (!known.has(s.id)) break;
  }
  return open;
});
