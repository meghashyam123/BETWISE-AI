import './index.css';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createBrowserRouter, createHashRouter, RouterProvider } from 'react-router';
import { HASH_ROUTER } from '@/config';
import { applyTheme, getPrefs } from '@/lib/prefs';
import { Root } from '@/root';
import { APP, SITE, START } from '@/routes';

applyTheme(getPrefs().theme);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (getPrefs().theme === 'system') applyTheme('system'); });
const router = (HASH_ROUTER ? createHashRouter : createBrowserRouter)([{ element: <Root />, children: [START, APP, SITE] }]);
const el = document.getElementById('root')!;
const app = <StrictMode><RouterProvider router={router} /></StrictMode>;
// Prerendered pages carry their path, so a cached page for another address is never hydrated by mistake.
if (el.firstElementChild && el.dataset.path === location.pathname.replace(/(.)\/$/, '$1')) hydrateRoot(el, app); else { el.textContent = ''; createRoot(el).render(app); }
// The offline copy is for people who use the app, not for someone reading one public page.
if ('serviceWorker' in navigator && location.pathname.startsWith('/app') && import.meta.env.PROD && !import.meta.env.VITE_NO_PWA) void import('@/pwa').then((m) => m.start());
