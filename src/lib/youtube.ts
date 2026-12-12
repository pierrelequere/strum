// Vidéos YouTube dans le Lecteur : lecteur officiel intégré (youtube-nocookie), et accords trouvés
// en écoutant pendant la lecture. Koa ne télécharge jamais la vidéo ni son son ; il garde seulement
// la liste des accords, datée en temps de vidéo.
import { writable, get } from 'svelte/store';
import { kvGet, kvSet } from './db';
import type { TimedChord } from './livelisten';

/** L'identifiant de la vidéo, à partir d'un lien (watch, youtu.be, shorts, embed, music) ou de l'identifiant seul. */
export function videoId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s.startsWith('http') ? s : 'https://' + s);
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    if (host === 'youtu.be') return /^[\w-]{11}/.exec(u.pathname.slice(1))?.[0] ?? null;
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const m = /^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(u.pathname);
      if (m) return m[1];
    }
  } catch { /* pas une adresse */ }
  return null;
}

export interface SavedVideo {
  id: string;
  title: string;
  added: number;
  bpm: number;
  beat: number;
  chords: TimedChord[];
}

// Vidéos gardées : seulement le titre et les accords.
export const videos = writable<SavedVideo[]>([]);
let loaded = false;
export const videosReady = kvGet<SavedVideo[]>('videos').then((l) => {
  if (Array.isArray(l)) videos.set(l);
  loaded = true;
});
videos.subscribe((l) => { if (loaded) void kvSet('videos', l); });
export function saveVideo(v: SavedVideo): void {
  videos.update((l) => [v, ...l.filter((x) => x.id !== v.id)]);
}
export function removeVideo(id: string): SavedVideo | undefined {
  const v = get(videos).find((x) => x.id === id);
  videos.update((l) => l.filter((x) => x.id !== id));
  return v;
}

// Vidéos de la séance (temporaires) : en mémoire seulement.
export const tempVideos = writable<SavedVideo[]>([]);

// ── Lecteur officiel ────────────────────────────────────────────────
export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(s: number, allow: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(r: number): void;
  getPlaybackRate?(): number;
  getVideoData(): { title?: string; author?: string };
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, o: object) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}
let api: Promise<YTNamespace> | null = null;
export function loadYouTube(): Promise<YTNamespace> {
  api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { api = null; reject(new Error('YouTube ne répond pas. Vérifie ta connexion.')); };
    document.head.appendChild(s);
  });
  return api;
}

/** La grille au format ChordPro de Koa (sans paroles), avec le lien vers la vidéo. */
export function videoToChordPro(v: SavedVideo, from: string): string {
  const beat = v.beat || 0.5;
  const out = [
    `{title: ${v.title || 'Vidéo YouTube'}}`,
    `{tempo: ${Math.round(60 / beat)}}`,
    '{time: 4/4}',
    '{x_grid: true}',
    `{x_from: ${from}}`,
    `{x_link: https://www.youtube.com/watch?v=${v.id}}`,
    '{x_note: Accords trouvés en écoutant la vidéo, à vérifier à l’oreille.}',
    '',
    '{start_of_verse: Morceau}'
  ];
  const real = v.chords.filter((c) => c.name !== 'N');
  const tokens: string[] = [];
  real.forEach((c, i) => {
    const end = real[i + 1]?.at ?? c.at + beat * 4;
    const beats = Math.max(1, Math.min(16, Math.round((end - c.at) / beat)));
    let left = beats;
    while (left > 0) {
      const n = Math.min(4, left);
      tokens.push(n === 4 ? `[${c.name}]` : `[${c.name}:${n}]`);
      left -= n;
    }
  });
  for (let i = 0; i < tokens.length; i += 4) out.push(tokens.slice(i, i + 4).join(' '));
  return out.join('\n');
}
