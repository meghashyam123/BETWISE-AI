import { monteCarlo, type SimInputs, type Uncertainties } from './simulation';
self.onmessage = (e: MessageEvent<{ inputs: SimInputs; uncertain: Uncertainties; runs: number; seed: number }>) => {
  const { inputs, uncertain, runs, seed } = e.data;
  try {
    const result = monteCarlo(inputs, uncertain, runs, seed, (progress) => self.postMessage({ progress }));
    self.postMessage({ result });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : 'Simulation failed' });
  }
};
