import { mergeConfig, type UserConfig } from 'vite';
import { fileURLToPath } from 'node:url';

/** One relocatable script for a static preview: hash routes, no server, no offline copy and no downloadable AI models. */
Object.assign(process.env, { VITE_BASE: './', VITE_ROUTER: 'hash', VITE_NO_BACKEND: '1', VITE_NO_PWA: '1' });
const base = (await import('./vite.config')).default as unknown as (e: object) => UserConfig;
const stub = fileURLToPath(new URL('./src/ai/preview-stub.ts', import.meta.url));
export default mergeConfig(base({ mode: 'production', command: 'build', isSsrBuild: false }), {
  resolve: { alias: [{ find: /^(@mlc-ai\/web-llm|@huggingface\/transformers|onnxruntime-web.*)$/, replacement: stub }] },
  build: { outDir: 'preview', emptyOutDir: true, rolldownOptions: { output: { codeSplitting: false, chunkFileNames: undefined } } },
});
