// Connexion avec Google (facultative) : sauvegarde et synchronisation entre appareils.
// Koa n'a pas de serveur. Les données vont dans le dossier caché de l'application, dans le Google Drive
// de la personne (« appDataFolder ») : seul Koa peut le lire, et elle peut le supprimer depuis Drive.
// Sont synchronisés : réglages, progression, chansons enregistrées, « Ma liste ». Les fichiers audio et
// les partitions restent sur l'appareil.
import { writable, get } from 'svelte/store';
import { prefs, progress, storedSongList, storedSongsStore, mergeStoredSongs, type Progress } from './stores';
import { favorites, recent } from './catalog';
import type { StoredSong } from './db';

export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
export const googleConfigured = !!CLIENT_ID;

const SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const FILE = 'koa-sauvegarde.json';

export interface Account {
  name: string;
  email: string;
  picture: string;
}
type SyncState = 'idle' | 'syncing' | 'ok' | 'error' | 'expired';

function stored<T>(key: string, initial: T) {
  let v = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw) v = JSON.parse(raw);
  } catch { /* rien */ }
  const s = writable<T>(v);
  s.subscribe((x) => {
    try {
      if (x === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(x));
    } catch { /* rien */ }
  });
  return s;
}
/** Le profil seulement (nom, e-mail, photo). Le jeton d'accès n'est jamais enregistré. */
export const account = stored<Account | null>('koa-google', null);
export const lastSync = stored<number | null>('koa-google-sync', null);
export const syncState = writable<SyncState>('idle');
export const syncMessage = writable('');

let token: { value: string; expires: number } | null = null;
let gis: Promise<void> | null = null;

interface TokenResponse { access_token?: string; expires_in?: number; error?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => void }
interface GoogleOAuth {
  accounts: {
    oauth2: {
      initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient;
      revoke: (t: string, done?: () => void) => void;
    };
  };
}
declare global { interface Window { google?: GoogleOAuth } }

function loadGis(): Promise<void> {
  gis ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gis = null; reject(new Error('Impossible de joindre Google. Vérifie ta connexion.')); };
    document.head.appendChild(s);
  });
  return gis;
}

/** Ouvre la fenêtre Google (à appeler depuis un clic). */
function requestToken(prompt: '' | 'consent' | 'select_account'): Promise<string> {
  return loadGis().then(
    () =>
      new Promise<string>((resolve, reject) => {
        const client = window.google!.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: SCOPE,
          callback: (r) => {
            if (r.error || !r.access_token) return reject(new Error('Connexion refusée.'));
            token = { value: r.access_token, expires: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 };
            resolve(r.access_token);
          },
          error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Fenêtre fermée.' : 'La fenêtre Google n’a pas pu s’ouvrir.'))
        });
        client.requestAccessToken({ prompt, login_hint: get(account)?.email });
      })
  );
}
const valid = () => (token && token.expires > Date.now() ? token.value : null);

async function api(url: string, init: RequestInit = {}): Promise<Response> {
  const t = valid();
  if (!t) throw Object.assign(new Error('expired'), { expired: true });
  const r = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}` } });
  if (r.status === 401) {
    token = null;
    throw Object.assign(new Error('expired'), { expired: true });
  }
  if (!r.ok) throw new Error(`Google Drive a répondu ${r.status}.`);
  return r;
}

// ── Contenu de la sauvegarde ────────────────────────────────────────
interface Backup {
  app: 'koa';
  version: 2;
  saved: string;
  prefs: object;
  progress: Progress;
  songs: StoredSong[];
  favorites: string[];
  recent: string[];
}
function snapshot(): Backup {
  return {
    app: 'koa',
    version: 2,
    saved: new Date().toISOString(),
    prefs: get(prefs),
    progress: get(progress),
    songs: storedSongList(),
    favorites: get(favorites),
    recent: get(recent)
  };
}
const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])];

/** Fusion : on garde le meilleur des deux côtés (rien n'est perdu). */
async function merge(remote: Partial<Backup>): Promise<number> {
  if (remote.progress) {
    const r = remote.progress;
    progress.update((p) => {
      const records = { ...p.records };
      for (const [k, v] of Object.entries(r.records ?? {})) records[k] = Math.max(records[k] ?? 0, v);
      return {
        ...p,
        knownChords: union(p.knownChords, r.knownChords),
        knownSongs: union(p.knownSongs, r.knownSongs),
        records,
        quizBest: Math.max(p.quizBest, r.quizBest ?? 0),
        findNoteBest: Math.max(p.findNoteBest, r.findNoteBest ?? 0)
      };
    });
  }
  if (remote.favorites) favorites.update((l) => union(l, remote.favorites));
  if (remote.recent) recent.update((l) => union(l, remote.recent).slice(0, 10));
  // Les réglages : ceux de l'appareil restent, sauf à la première connexion de cet appareil.
  if (remote.prefs && !get(lastSync)) prefs.update((p) => ({ ...p, ...remote.prefs }));
  return remote.songs ? mergeStoredSongs(remote.songs) : 0;
}

async function findFile(): Promise<string | null> {
  const q = encodeURIComponent(`name='${FILE}'`);
  const r = await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)`);
  const j = (await r.json()) as { files?: { id: string }[] };
  return j.files?.[0]?.id ?? null;
}
async function upload(id: string | null, data: Backup): Promise<string> {
  const body = JSON.stringify(data);
  if (id) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    return id;
  }
  const boundary = 'koa' + Math.random().toString(36).slice(2);
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: FILE, parents: ['appDataFolder'] }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: multipart
  });
  return ((await r.json()) as { id: string }).id;
}

let fileId: string | null = null;
let running: Promise<void> | null = null;

/** Télécharge, fusionne, puis renvoie la version fusionnée. */
export function syncNow(): Promise<void> {
  running ??= (async () => {
    syncState.set('syncing');
    try {
      fileId ??= await findFile();
      let added = 0;
      if (fileId) {
        const r = await api(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
        const remote = (await r.json()) as Partial<Backup>;
        if (remote?.app === 'koa') added = await merge(remote);
      }
      fileId = await upload(fileId, snapshot());
      lastSync.set(Date.now());
      syncState.set('ok');
      syncMessage.set(added ? `${added} chanson${added > 1 ? 's' : ''} récupérée${added > 1 ? 's' : ''} d'un autre appareil.` : '');
    } catch (e) {
      if ((e as { expired?: boolean }).expired) syncState.set('expired');
      else {
        syncState.set('error');
        syncMessage.set(e instanceof Error ? e.message : 'La synchronisation a échoué.');
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Bouton « Se connecter avec Google ». */
export async function signIn(): Promise<void> {
  syncMessage.set('');
  const t = await requestToken(get(account) ? '' : 'select_account');
  const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${t}` } });
  if (!r.ok) throw new Error('Impossible de lire ton profil Google.');
  const u = (await r.json()) as { name?: string; email?: string; picture?: string };
  account.set({ name: u.name ?? u.email ?? 'Compte Google', email: u.email ?? '', picture: u.picture ?? '' });
  await syncNow();
}
/** Après une heure, Google demande de confirmer : un clic suffit. */
export async function reconnect(): Promise<void> {
  await requestToken('');
  await syncNow();
}
export function signOut(): void {
  const t = token?.value;
  token = null;
  fileId = null;
  if (t) window.google?.accounts.oauth2.revoke(t);
  account.set(null);
  lastSync.set(null);
  syncState.set('idle');
  syncMessage.set('');
}

// Synchronisation automatique, quelques secondes après chaque changement (si la session est ouverte).
let timer = 0;
let armed = false;
function schedule() {
  if (!armed || !get(account) || !valid()) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => void syncNow(), 4000);
}
setTimeout(() => (armed = true), 1500); // ignorer le chargement initial
prefs.subscribe(schedule);
progress.subscribe(schedule);
favorites.subscribe(schedule);
storedSongsStore.subscribe(schedule);
