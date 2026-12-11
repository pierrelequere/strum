// Fichiers ouverts dans le Lecteur : partitions (Guitar Pro, MusicXML) et enregistrements audio.
// Ils restent sur l'appareil, dans IndexedDB : rien n'est envoyé nulle part.
import { writable } from 'svelte/store';
import { kvGet, kvSet } from './db';

export interface ScoreFile {
  id: string;
  name: string;
  size: number;
  added: number;
}
export const SCORE_EXT = ['gp', 'gp3', 'gp4', 'gp5', 'gpx', 'xml', 'musicxml', 'mxl'];
export const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'webm'];
export const ACCEPTED = [...SCORE_EXT, ...AUDIO_EXT].map((e) => '.' + e).join(',') + ',audio/*';
export const MAX_SIZE = 15 * 1024 * 1024;
export const MAX_AUDIO = 60 * 1024 * 1024;
export const isAudio = (name: string) => AUDIO_EXT.includes(name.split('.').pop()?.toLowerCase() ?? '');

export const scoreFiles = writable<ScoreFile[]>([]);
export const scoresReady = kvGet<ScoreFile[]>('scores').then((l) => {
  if (Array.isArray(l)) scoreFiles.set(l);
});
let current: ScoreFile[] = [];
scoreFiles.subscribe((l) => (current = l));

export async function addScoreFile(file: File): Promise<ScoreFile> {
  const audio = isAudio(file.name) || file.type.startsWith('audio/');
  if (!audio && !SCORE_EXT.includes(file.name.split('.').pop()?.toLowerCase() ?? '')) throw new Error('Format non pris en charge. Ouvre un fichier Guitar Pro, MusicXML ou audio (MP3, M4A, WAV…).');
  if (file.size > (audio ? MAX_AUDIO : MAX_SIZE)) throw new Error(audio ? 'Ce fichier audio dépasse 60 Mo.' : 'Ce fichier dépasse 15 Mo.');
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
  await kvSet('analysis:' + id, null);
}

/** Remet un fichier retiré (pour « Annuler »), à sa place dans la liste. */
export async function restoreScoreFile(entry: ScoreFile, data: ArrayBuffer, index: number): Promise<void> {
  await kvSet('score:' + entry.id, data);
  const list = current.filter((x) => x.id !== entry.id);
  list.splice(Math.min(index, list.length), 0, entry);
  scoreFiles.set(list);
  await kvSet('scores', list);
}

/** Fichiers temporaires : en mémoire seulement, jamais enregistrés. Ils disparaissent quand on ferme Koa. */
export const tempFiles = writable<{ entry: ScoreFile; data: ArrayBuffer }[]>([]);
export const isTempFile = (id: string) => id.startsWith('t-');
export async function addTempFile(file: File): Promise<ScoreFile> {
  const audio = isAudio(file.name) || file.type.startsWith('audio/');
  if (!audio && !SCORE_EXT.includes(file.name.split('.').pop()?.toLowerCase() ?? '')) throw new Error('Format non pris en charge. Ouvre un fichier Guitar Pro, MusicXML ou audio (MP3, M4A, WAV…).');
  if (file.size > 200 * 1024 * 1024) throw new Error('Ce fichier dépasse 200 Mo.');
  const entry: ScoreFile = { id: 't-' + Math.random().toString(36).slice(2, 9), name: file.name, size: file.size, added: Date.now() };
  const data = await file.arrayBuffer();
  tempFiles.update((l) => [{ entry, data }, ...l]);
  return entry;
}
export function removeTempFile(id: string): void {
  tempFiles.update((l) => l.filter((x) => x.entry.id !== id));
}
