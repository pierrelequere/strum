// État partagé : réglages, progression, chansons. Sauvegardé dans IndexedDB.
import { writable, derived, get, type Writable } from 'svelte/store';
import { kvGet, kvSet, songsAll, songPut, songDelete, type StoredSong } from './db';
import { parseChordPro, type Song } from './chordpro';

export type ThemeName = 'carnet' | 'nuit' | 'plage';

export interface Prefs {
  lefty: boolean;
  lowG: boolean;
  tempoPct: number; // tempo par défaut du lecteur (40 à 100)
  metronomeInPlayer: boolean;
  countIn: boolean;
  handView: boolean;
}
const DEFAULT_PREFS: Prefs = { lefty: false, lowG: false, tempoPct: 70, metronomeInPlayer: true, countIn: true, handView: false };

export interface Progress {
  knownChords: string[];
  knownSongs: string[]; // chansons que je sais jouer
  records: Record<string, number>; // changement éclair : "C>Am" -> meilleur score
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

// ── Thème : localStorage, comme demandé, pour l'appliquer avant le premier affichage ──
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

// ── Chansons : celles du livre + celles importées ──
const builtInSources = import.meta.glob('../songs/*.cho', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export const builtInSongs: Song[] = Object.keys(builtInSources)
  .sort()
  .map((k) => parseChordPro(builtInSources[k], true));

export const userSongs = writable<Song[]>([]);
export const songsReady = songsAll().then((list) => {
  userSongs.set(list.sort((a, b) => a.added - b.added).map((s) => ({ ...parseChordPro(s.source, false), id: s.id })));
});
export const allSongs = derived(userSongs, (u) => [...builtInSongs, ...u]);

export async function importSong(source: string): Promise<Song> {
  const song = parseChordPro(source, false);
  if (!song.events.length) throw new Error('Aucun accord trouvé. Les accords s’écrivent entre crochets : [C]Au clair…');
  const taken = new Set(get(allSongs).map((s) => s.id));
  let id = 'perso-' + song.id;
  let n = 2;
  while (taken.has(id)) id = `perso-${song.id}-${n++}`;
  const stored: StoredSong = { id, source, added: Date.now() };
  await songPut(stored);
  const withId = { ...song, id };
  userSongs.update((l) => [...l, withId]);
  return withId;
}
export async function removeSong(id: string): Promise<void> {
  await songDelete(id);
  userSongs.update((l) => l.filter((s) => s.id !== id));
}

export function toggleKnownChord(name: string, on?: boolean): void {
  progress.update((p) => {
    const set = new Set(p.knownChords);
    const want = on ?? !set.has(name);
    if (want) set.add(name);
    else set.delete(name);
    return { ...p, knownChords: [...set] };
  });
}
export function toggleKnownSong(id: string, on?: boolean): void {
  progress.update((p) => {
    const set = new Set(p.knownSongs);
    const want = on ?? !set.has(id);
    if (want) set.add(id);
    else set.delete(id);
    return { ...p, knownSongs: [...set] };
  });
}
export function saveRecord(pair: string, value: number): boolean {
  let better = false;
  progress.update((p) => {
    if ((p.records[pair] ?? 0) < value) {
      better = true;
      return { ...p, records: { ...p.records, [pair]: value } };
    }
    return p;
  });
  return better;
}

/** Ordre du chemin : les chansons du livre, de la plus facile à la plus dure. */
export const pathOrder: Song[] = [...builtInSongs].sort((a, b) => a.level.score - b.level.score);
export const unlocked = derived(progress, (p) => {
  const open = new Set<string>();
  for (const s of pathOrder) {
    open.add(s.id);
    if (!p.knownSongs.includes(s.id)) break;
  }
  return open;
});
