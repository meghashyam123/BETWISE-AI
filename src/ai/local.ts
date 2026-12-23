import type { InitProgressReport, MLCEngine } from '@mlc-ai/web-llm';
import { z } from 'zod';
import { TASKS, type TaskName } from '@shared/ai';

/** Apache-2.0 models only. Sizes are approximate; the browser shows real progress while downloading. */
export const LOCAL_MODELS = [
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', name: 'Qwen2.5 0.5B', download: 'about 290 MB', vramMb: 945, license: 'Apache-2.0', note: 'Fastest. Good for rewriting and short summaries, weak at the Boardroom.' },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', name: 'Qwen2.5 1.5B', download: 'about 880 MB', vramMb: 1630, license: 'Apache-2.0', note: 'The best balance for most laptops.' },
  { id: 'SmolLM2-1.7B-Instruct-q4f16_1-MLC', name: 'SmolLM2 1.7B', download: 'about 960 MB', vramMb: 1775, license: 'Apache-2.0', note: 'An alternative with a different writing style.' },
];
export interface Compat { ok: boolean; reason?: string; gpu?: string; f16?: boolean; memoryGb?: number }
export async function checkCompat(): Promise<Compat> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string>; info?: { vendor?: string; architecture?: string } } | null> } }).gpu;
  const memoryGb = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  if (!gpu) return { ok: false, reason: 'This browser does not support WebGPU. Recent desktop Chrome, Edge and Safari do.', memoryGb };
  const a = await gpu.requestAdapter().catch(() => null);
  if (!a) return { ok: false, reason: 'No usable graphics device was found.', memoryGb };
  const f16 = a.features.has('shader-f16');
  return { ok: f16, reason: f16 ? undefined : 'Your graphics device lacks 16-bit shader support, which these models need.', gpu: [a.info?.vendor, a.info?.architecture].filter(Boolean).join(' ') || undefined, f16, memoryGb };
}
let engine: MLCEngine | null = null;
let current: string | null = null;
const listeners = new Set<() => void>();
export const onLocalChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const emit = () => listeners.forEach((f) => f());
export const isLoaded = () => !!engine;
export const loadedModel = () => current;

/** Only ever called from an explicit "Download and load" click. */
export async function loadModel(id: string, onProgress: (p: InitProgressReport) => void) {
  const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
  await engine?.unload();
  engine = null;
  current = null;
  engine = await CreateMLCEngine(id, { initProgressCallback: onProgress });
  current = id;
  emit();
}
export async function cachedModels(): Promise<string[]> {
  const { hasModelInCache } = await import('@mlc-ai/web-llm');
  const r = await Promise.all(LOCAL_MODELS.map(async (m) => ((await hasModelInCache(m.id).catch(() => false)) ? m.id : null)));
  return r.filter((x): x is string => !!x);
}
export async function removeModel(id: string) {
  const { deleteModelAllInfoInCache } = await import('@mlc-ai/web-llm');
  if (current === id) { await engine?.unload(); engine = null; current = null; }
  await deleteModelAllInfoInCache(id);
  emit();
}
export async function generate(p: { system: string; user: string }, task: TaskName, onToken?: (t: string) => void): Promise<string> {
  if (!engine) throw new Error('No local model loaded');
  const t = TASKS[task];
  const stream = await engine.chat.completions.create({
    messages: [{ role: 'system', content: p.system }, { role: 'user', content: p.user }],
    temperature: 0.3,
    max_tokens: Math.min(t.maxOut, 1600),
    stream: true,
    ...(t.kind === 'json' ? { response_format: { type: 'json_object' as const, schema: JSON.stringify(z.toJSONSchema(t.schema, { io: 'input' })) } } : {}),
  });
  let out = '';
  for await (const c of stream) { out += c.choices[0]?.delta?.content ?? ''; onToken?.(out); }
  return out;
}

/* ---------- Optional semantic embeddings (Transformers.js, all-MiniLM-L6-v2, Apache-2.0, ~23 MB) ---------- */
type Extractor = (t: string[], o: object) => Promise<{ tolist(): number[][] }>;
let extractor: Extractor | null = null;
export const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2';
export const embeddingsReady = () => !!extractor;
export async function loadEmbeddings(onProgress?: (pct: number) => void) {
  if (extractor) return;
  const [{ pipeline, env }, wasm, mjs] = await Promise.all([import('@huggingface/transformers'), import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'), import('onnxruntime-web/ort-wasm-simd-threaded.mjs?url')]);
  // Serve the runtime from this site instead of a public CDN.
  if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = { wasm: wasm.default, mjs: mjs.default };
  extractor = (await pipeline('feature-extraction', EMBED_MODEL, { device: 'wasm', dtype: 'q8', progress_callback: (p: { progress?: number }) => p.progress && onProgress?.(p.progress) } as never)) as unknown as Extractor;
  emit();
}
const memo = new Map<string, number[]>();
export async function embed(texts: string[]): Promise<number[][]> {
  if (!extractor) throw new Error('Embeddings are not loaded');
  const missing = [...new Set(texts.filter((t) => !memo.has(t)))];
  for (let i = 0; i < missing.length; i += 32) {
    const batch = missing.slice(i, i + 32);
    const v = (await extractor(batch.map((x) => x.slice(0, 1000)), { pooling: 'mean', normalize: true })).tolist();
    batch.forEach((t, j) => memo.set(t, v[j]!));
  }
  return texts.map((t) => memo.get(t)!);
}
export const cosine = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
