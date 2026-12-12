// Côté page : envoie le son au worker du modèle BTC et récupère un accord par trame.
// Le modèle (5,7 Mo) n'est téléchargé qu'à la première analyse, puis gardé en cache.

export interface FrameLabels { labels: Uint8Array; unit: number }

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

function getWorker(): Worker {
  worker ??= new Worker(new URL('./btc.worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

/** `audio` : mono à 22 050 Hz. */
export function btcLabels(audio: Float32Array, progress: (p: number) => void = () => {}): Promise<FrameLabels> {
  const job = queue.then(
    () =>
      new Promise<FrameLabels>((resolve, reject) => {
        const w = getWorker();
        w.onmessage = (e: MessageEvent) => {
          const m = e.data as { type: string; p?: number; labels?: Uint8Array; unit?: number; message?: string };
          if (m.type === 'progress') progress(m.p ?? 0);
          else if (m.type === 'done') resolve({ labels: m.labels!, unit: m.unit! });
          else if (m.type === 'error') reject(new Error(m.message));
        };
        w.onerror = (e) => {
          worker = null;
          reject(new Error(e.message || 'Le modèle d’accords n’a pas pu démarrer.'));
        };
        w.postMessage({ base: import.meta.env.BASE_URL, audio: audio.slice() });
      })
  );
  queue = job.catch(() => {});
  return job;
}

export const btcAvailable = () => typeof Worker !== 'undefined';
