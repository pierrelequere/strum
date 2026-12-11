// Petit accès à IndexedDB, sans dépendance. Aucun compte, aucun serveur : tout reste sur l'appareil.

const DB_NAME = 'koa';
const VERSION = 1;
let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    return await run<T>('kv', 'readonly', (s) => s.get(key) as IDBRequest<T>);
  } catch {
    return undefined;
  }
}
export async function kvSet(key: string, value: unknown): Promise<void> {
  try {
    await run('kv', 'readwrite', (s) => s.put(value, key));
  } catch {
    /* stockage indisponible (navigation privée) : on continue sans sauvegarde */
  }
}

export interface StoredSong {
  id: string;
  source: string; // texte ChordPro
  added: number;
}
export async function songsAll(): Promise<StoredSong[]> {
  try {
    return await run<StoredSong[]>('songs', 'readonly', (s) => s.getAll() as IDBRequest<StoredSong[]>);
  } catch {
    return [];
  }
}
export async function songPut(song: StoredSong): Promise<void> {
  await run('songs', 'readwrite', (s) => s.put(song));
}
export async function songDelete(id: string): Promise<void> {
  await run('songs', 'readwrite', (s) => s.delete(id));
}
export async function wipeAll(): Promise<void> {
  await run('kv', 'readwrite', (s) => s.clear());
  await run('songs', 'readwrite', (s) => s.clear());
}
