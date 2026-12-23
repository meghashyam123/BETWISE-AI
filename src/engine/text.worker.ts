import { clusterTexts } from './text';
self.onmessage = (e: MessageEvent<{ docs: string[]; k?: number }>) => {
  try { self.postMessage({ clusters: clusterTexts(e.data.docs, e.data.k) }); } catch (err) { self.postMessage({ error: err instanceof Error ? err.message : 'Grouping failed' }); }
};
