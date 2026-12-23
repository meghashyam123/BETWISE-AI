import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ isSsrBuild }) => ({
  // VITE_BASE=./ produces a relocatable build for static previews (used with VITE_ROUTER=hash).
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    tailwindcss(),
    !isSsrBuild &&
      !process.env.VITE_NO_PWA &&
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['favicon.svg', 'og.png'],
        manifest: {
          name: 'Betwise AI',
          short_name: 'Betwise',
          description: 'Make better product decisions before you build.',
          theme_color: '#0B1220',
          background_color: '#F8FAFC',
          display: 'standalone',
          start_url: '/app',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,woff2,png}'],
          // Optional AI runtimes are several MB. They are fetched only after explicit consent, never precached.
          globIgnores: ['**/webllm-*', '**/transformers-*', '**/ort-*', '**/exceljs-*'],
          maximumFileSizeToCacheInBytes: 3_000_000,
          navigateFallback: '/app-shell.html',
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
  ],
  resolve: { alias: { '@': r('./src'), '@shared': r('./shared') } },
  worker: { format: 'es' as const },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 1600 },
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  preview: { port: 4173 },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts', 'shared/**/*.test.ts'],
  },
}));
