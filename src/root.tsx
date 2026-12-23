import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { Toaster } from 'sonner';
import { ErrorBoundary } from '@/components/error';
import { PageSkeleton, TipProvider } from '@/components/ui';
/** Shared by the browser and the prerenderer, so the two produce the same tree. */
export const Root = () => <TipProvider delayDuration={250}><ErrorBoundary><Suspense fallback={<div className="p-8"><PageSkeleton /></div>}><Outlet /></Suspense></ErrorBoundary><Toaster position="bottom-right" toastOptions={{ style: { background: 'var(--raised)', color: 'var(--ink)', border: '1px solid var(--line)' } }} /></TipProvider>;
