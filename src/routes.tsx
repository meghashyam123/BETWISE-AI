import { lazy, type ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import { SiteLayout } from '@/site/layout';
import Home from '@/site/home';
import NotFound from '@/site/not-found';

const p = (f: () => Promise<{ default: ComponentType }>) => { const C = lazy(f); return <C />; };
type PageName = Exclude<keyof typeof import('@/site/pages'), 'SignIn'>;
const s = (n: PageName) => p(() => import('@/site/pages').then((m) => ({ default: m[n] })));
export const SITE: RouteObject = {
  element: <SiteLayout />,
  children: [
    { index: true, element: <Home /> }, { path: 'product', element: s('Product') }, { path: 'features', element: s('Features') }, { path: 'how-it-works', element: s('How') }, { path: 'playground', element: s('Playground') }, { path: 'use-cases', element: s('UseCases') },
    { path: 'tools', element: s('Tools') }, { path: 'tools/:slug', element: p(() => import('@/tools/view')) }, { path: 'templates', element: s('PublicTemplates') }, { path: 'free-access', element: s('FreeAccess') }, { path: 'integrations', element: s('PublicIntegrations') }, { path: 'resources', element: s('Resources') },
    { path: 'blog', element: s('Blog') }, { path: 'blog/:slug', element: s('BlogPost') }, { path: 'about', element: s('About') }, { path: 'contact', element: s('Contact') }, { path: 'help', element: s('Help') }, { path: 'security', element: s('Security') }, { path: 'privacy', element: s('Privacy') }, { path: 'terms', element: s('Terms') },
    { path: 'sign-in', element: p(() => import('@/site/pages').then((m) => ({ default: () => <m.SignIn /> }))) }, { path: 'sign-up', element: s('SignUp') }, { path: 'shared/:token', element: p(() => import('@/site/shared')) }, { path: '*', element: <NotFound /> },
  ],
};
const LabList = lazy(() => import('@/app/pages/lab-list'));
export const START: RouteObject = { path: 'app/start', element: p(() => import('@/app/pages/start')) };
export const APP: RouteObject = {
  path: 'app', element: p(() => import('@/app/shell').then((m) => ({ default: m.Shell }))),
  children: [
    { index: true, element: p(() => import('@/app/pages/overview')) }, { path: 'ask', element: p(() => import('@/app/pages/ask')) }, { path: 'decisions', element: <LabList /> }, { path: 'lab', element: <LabList lab /> }, { path: 'projects', element: p(() => import('@/app/pages/projects')) },
    { path: 'feedback', element: p(() => import('@/app/pages/feedback')) }, { path: 'opportunities', element: p(() => import('@/app/pages/opportunities')) }, { path: 'competitors', element: p(() => import('@/app/pages/competitors')) }, { path: 'personas', element: p(() => import('@/app/pages/personas')) },
    { path: 'lab/new', element: p(() => import('@/app/pages/lab-new')) }, { path: 'lab/:id', element: p(() => import('@/app/pages/lab-detail')) }, { path: 'boardroom/:id?', element: p(() => import('@/app/pages/boardroom')) }, { path: 'simulator/:id?', element: p(() => import('@/app/pages/simulator')) }, { path: 'prioritization', element: p(() => import('@/app/pages/prioritization')) }, { path: 'business-case', element: p(() => import('@/app/pages/business-case')) },
    { path: 'prd/:id?', element: p(() => import('@/app/pages/prd')) }, { path: 'roadmap', element: p(() => import('@/app/pages/roadmap')) }, { path: 'experiments/:id?', element: p(() => import('@/app/pages/experiments')) }, { path: 'launch', element: p(() => import('@/app/pages/launch')) },
    { path: 'impact', element: p(() => import('@/app/pages/impact')) }, { path: 'metrics', element: p(() => import('@/app/pages/metrics')) }, { path: 'journal', element: p(() => import('@/app/pages/journal')) },
    { path: 'team', element: p(() => import('@/app/pages/team')) }, { path: 'templates', element: p(() => import('@/app/pages/templates')) }, { path: 'integrations', element: p(() => import('@/app/pages/integrations')) }, { path: 'notifications', element: p(() => import('@/app/pages/notifications')) }, { path: 'settings', element: p(() => import('@/app/pages/settings')) }, { path: 'usage', element: p(() => import('@/app/pages/usage')) }, { path: 'quality', element: p(() => import('@/app/pages/quality')) }, { path: 'founder', element: p(() => import('@/app/pages/founder')) }, { path: '*', element: <NotFound /> },
  ],
};
