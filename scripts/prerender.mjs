/* global self */
/** Writes one HTML file per public page, plus app-shell.html, sitemap.xml and robots.txt. Runs after both Vite builds. */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';
import { generateSW } from 'workbox-build';

const out = 'dist';
// Vite reads .env files only for its own builds, so this script has to load them too.
const env = loadEnv('production', process.cwd(), 'VITE_');
const site = (env.VITE_SITE_URL ?? '').replace(/\/$/, '');
const tpl = await readFile(join(out, 'index.html'), 'utf8');
const { render, ROUTES } = await import(pathToFileURL(join(process.cwd(), 'dist-ssr/entry-server.js')).href);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const head = (m) => {
  const url = site ? site + m.path : '';
  const ld = m.path === '/' ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Betwise AI', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', description: m.description, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } })}</script>` : '';
  return [`<title>${esc(m.title)}</title>`, `<meta name="description" content="${esc(m.description)}" />`, m.noindex && '<meta name="robots" content="noindex" />', url && `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />', '<meta property="og:site_name" content="Betwise AI" />', `<meta property="og:title" content="${esc(m.title)}" />`, `<meta property="og:description" content="${esc(m.description)}" />`, url && `<meta property="og:url" content="${url}" />`, `<meta property="og:image" content="${site}/og.png" />`, '<meta name="twitter:card" content="summary_large_image" />', ld].filter(Boolean).join('\n    ');
};
const page = (m, body) => tpl.replace(/<!--head-->[\s\S]*?<!--\/head-->/, () => head(m)).replace('<div id="root"><!--app--></div>', () => `<div id="root" data-path="${m.path}">${body}</div>`);
if (!tpl.includes('<!--app-->') || !tpl.includes('<!--head-->')) throw new Error('index.html lost its prerender markers');

// The app routes get an empty shell, never a prerendered marketing page.
await writeFile(join(out, 'app-shell.html'), tpl.replace('<!--app-->', '').replace(/<!--head-->[\s\S]*?<!--\/head-->/, '<title>Betwise AI</title>\n    <meta name="description" content="" />\n    <meta name="robots" content="noindex" />'));
for (const m of ROUTES) {
  const f = m.path === '/' ? join(out, 'index.html') : join(out, `${m.path}.html`);
  await mkdir(dirname(f), { recursive: true });
  const body = await render(m.path);
  if (body.length < 2000) throw new Error(`${m.path} rendered almost nothing`);
  await writeFile(f, page(m, body));
}
await writeFile(join(out, '404.html'), page({ path: '/404', title: 'Page not found | Betwise AI', description: '', noindex: true }, await render('/404')));
const pub = ROUTES.filter((r) => !r.noindex);
if (site) await writeFile(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pub.map((r) => `  <url><loc>${site}${r.path}</loc></url>`).join('\n')}\n</urlset>\n`);
else console.warn('VITE_SITE_URL is not set: canonical links and sitemap.xml were skipped.');
await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /api\nDisallow: /shared\n${site ? `Sitemap: ${site}/sitemap.xml\n` : ''}`);
await rm('dist-ssr', { recursive: true, force: true });
if (!env.VITE_NO_PWA) {
  const sw = await generateSW({
    globDirectory: out, swDest: join(out, 'sw.js'), cleanupOutdatedCaches: true, sourcemap: false, inlineWorkboxRuntime: true,
    // The app and its styles work offline. Public pages are saved as they are visited.
    globPatterns: ['app-shell.html', 'theme.js', 'favicon.svg', 'icon-192.png', 'manifest.webmanifest', 'assets/**/*.{js,css,mjs,woff2}'],
    // AI runtimes load only after the person agrees. File readers and exporters are saved the first time they are used.
    globIgnores: ['**/exceljs*', '**/pptxgen*', '**/jspdf*', '**/html2canvas*', '**/pdf*', '**/dist-*', '**/web-llm-*', '**/transformers*', '**/ort*', '**/inter-*-ext-*', '**/inter-{cyrillic,greek,vietnamese}*'],
    maximumFileSizeToCacheInBytes: 3_000_000,
    navigateFallback: '/app-shell.html', navigateFallbackAllowlist: [/^\/app(\/|$)/],
    runtimeCaching: [{ urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/assets/') && !/web-llm|ort-|transformers/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'assets', expiration: { maxEntries: 120 } } }, { urlPattern: ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/shared/'), handler: 'NetworkFirst', options: { cacheName: 'pages', networkTimeoutSeconds: 4, expiration: { maxEntries: 60 } } }],
  });
  console.log(`Offline copy: ${sw.count} files, ${(sw.size / 1e6).toFixed(1)} MB`);
}
console.log(`Prerendered ${ROUTES.length} pages`);
