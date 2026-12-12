// Le modèle d'accords tourne ici, dans un fil séparé : la page reste fluide pendant l'analyse.
import { loadModel, recognize, FRAME } from './btc-core';

self.onmessage = async (e: MessageEvent<{ base: string; audio: Float32Array }>) => {
  try {
    await loadModel(e.data.base);
    const labels = recognize(e.data.audio, (p) => self.postMessage({ type: 'progress', p }));
    self.postMessage({ type: 'done', labels, unit: FRAME }, { transfer: [labels.buffer] });
  } catch (err) {
    self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
