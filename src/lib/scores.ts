// Fichiers de partitions (Guitar Pro, MusicXML) ouverts dans le Studio.
// Ils restent sur l'appareil, dans IndexedDB : rien n'est envoyé nulle part.
import { writable } from 'svelte/store';
import { kvGet, kvSet } from './db';

export interface ScoreFile {
  id: string;
  name: string;
  size: number;
  added: number;
}
export const ACCEPTED = '.gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl';
export const MAX_SIZE = 15 * 1024 * 1024;

export const scoreFiles = writable<ScoreFile[]>([]);
export const scoresReady = kvGet<ScoreFile[]>('scores').then((l) => {
  if (Array.isArray(l)) scoreFiles.set(l);
});
let current: ScoreFile[] = [];
scoreFiles.subscribe((l) => (current = l));

export async function addScoreFile(file: File): Promise<ScoreFile> {
  if (file.size > MAX_SIZE) throw new Error('Ce fichier dépasse 15 Mo.');
  const data = await file.arrayBuffer();
  const entry: ScoreFile = { id: 's-' + Math.random().toString(36).slice(2, 9), name: file.name, size: file.size, added: Date.now() };
  await kvSet('score:' + entry.id, data);
  const list = [entry, ...current];
  scoreFiles.set(list);
  await kvSet('scores', list);
  return entry;
}
export async function readScoreFile(id: string): Promise<ArrayBuffer | undefined> {
  return kvGet<ArrayBuffer>('score:' + id);
}
export async function removeScoreFile(id: string): Promise<void> {
  const list = current.filter((x) => x.id !== id);
  scoreFiles.set(list);
  await kvSet('scores', list);
  await kvSet('score:' + id, null);
}

/** Remet un fichier retiré (pour « Annuler »), à sa place dans la liste. */
export async function restoreScoreFile(entry: ScoreFile, data: ArrayBuffer, index: number): Promise<void> {
  await kvSet('score:' + entry.id, data);
  const list = current.filter((x) => x.id !== entry.id);
  list.splice(Math.min(index, list.length), 0, entry);
  scoreFiles.set(list);
  await kvSet('scores', list);
}
