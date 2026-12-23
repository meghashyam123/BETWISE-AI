import { ChevronDown, Menu as MenuIcon, X } from 'lucide-react';
import { DropdownMenu as DM } from 'radix-ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { ConsentHost } from '@/components/ai';
import { Logo } from '@/components/logo';
import { Button, LinkButton } from '@/components/ui';
import { BRAND } from '@/config';
import { trackOnce } from '@/lib/track';
import { cn } from '@/lib/utils';
import { metaFor } from './routes';

const NAV: { l: string; to?: string; items?: [string, string, string][] }[] = [
  { l: 'Product', items: [['Overview', '/product', 'The whole workspace in one page'], ['Features', '/features', 'Everything it does, in detail'], ['How it works', '/how-it-works', 'The steps and the formulas'], ['Playground', '/playground', 'Try it without an account'], ['Integrations', '/integrations', 'Files, tokens and setup']] },
  { l: 'Solutions', to: '/use-cases' }, { l: 'Free Tools', to: '/tools' },
  { l: 'Resources', items: [['Guides', '/resources', 'Methods explained plainly'], ['Blog', '/blog', 'Notes on product decisions'], ['Templates', '/templates', 'Starting points to adapt'], ['Help center', '/help', 'Answers to common questions'], ['Security', '/security', 'Where your data goes']] },
  { l: 'Free Access', to: '/free-access' },
];
export const Wrap = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={cn('mx-auto w-full max-w-[1160px] px-5 sm:px-8', className)}>{children}</div>;
export function SiteLayout() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    setOpen(false);
    const m = metaFor(loc.pathname);
    document.title = m.title;
    document.querySelector('meta[name=description]')?.setAttribute('content', m.description);
    if (first.current) { first.current = false; trackOnce('landing_page_viewed'); return; }
    if (loc.hash) document.getElementById(loc.hash.slice(1))?.scrollIntoView(); else window.scrollTo(0, 0);
  }, [loc.pathname, loc.hash]);
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-accent-strong focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <header className="no-print sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur"><Wrap className="flex h-16 items-center gap-6"><Link to="/" aria-label={`${BRAND.name} home`}><Logo /></Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">{NAV.map((n) => n.items ? <DM.Root key={n.l}><DM.Trigger className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink data-[state=open]:text-ink">{n.l}<ChevronDown aria-hidden className="size-3.5" /></DM.Trigger><DM.Portal><DM.Content align="start" sideOffset={6} className="anim-pop z-50 w-72 rounded-xl border border-line bg-raised p-1.5 shadow-pop">{n.items.map(([l, to, d]) => <DM.Item key={to} asChild><Link to={to} className="block rounded-lg px-3 py-2 outline-none data-[highlighted]:bg-muted"><span className="block text-sm font-medium">{l}</span><span className="text-[13px] text-ink-2">{d}</span></Link></DM.Item>)}</DM.Content></DM.Portal></DM.Root> : <Link key={n.l} to={n.to!} aria-current={loc.pathname.startsWith(n.to!) ? 'page' : undefined} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink aria-[current=page]:text-ink">{n.l}</Link>)}</nav>
        <div className="ml-auto flex items-center gap-2"><LinkButton to="/sign-in" variant="ghost" className="hidden sm:inline-flex">Sign In</LinkButton><LinkButton to="/app/start" variant="primary">Get Started Free</LinkButton><Button size="icon" variant="ghost" className="lg:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <MenuIcon />}</Button></div></Wrap>
        {open && <nav aria-label="Mobile" className="max-h-[calc(100dvh-64px)] overflow-y-auto border-t border-line bg-bg px-5 pb-6 pt-2 lg:hidden">{NAV.map((n) => <div key={n.l} className="border-b border-line py-2">{n.to ? <Link to={n.to} className="block py-1.5 font-medium">{n.l}</Link> : <><p className="py-1.5 text-[13px] text-ink-2">{n.l}</p>{n.items!.map(([l, to]) => <Link key={to} to={to} className="block py-1.5 font-medium">{l}</Link>)}</>}</div>)}<Link to="/sign-in" className="block py-3 font-medium">Sign In</Link></nav>}
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none"><Outlet /></main>
      <Footer /><ConsentHost />
    </div>
  );
}
const FOOT: [string, [string, string][]][] = [['Product', [['Overview', '/product'], ['Features', '/features'], ['How it works', '/how-it-works'], ['Playground', '/playground'], ['Free access', '/free-access'], ['Integrations', '/integrations']]], ['Tools', [['All 20 tools', '/tools'], ['RICE Calculator', '/tools/rice-calculator'], ['A/B Test Designer', '/tools/ab-test-designer'], ['PRD Generator', '/tools/ai-prd-generator'], ['SaaS ROI Calculator', '/tools/saas-roi-calculator'], ['Templates', '/templates']]], ['Learn', [['Use cases', '/use-cases'], ['Resources', '/resources'], ['Blog', '/blog'], ['Help center', '/help'], ['About', '/about'], ['Contact', '/contact']]], ['Trust', [['Security', '/security'], ['Privacy', '/privacy'], ['Terms', '/terms']]]];
function Footer() {
  return <footer className="no-print bg-navy text-[#c6d0e0]"><Wrap className="grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(4,1fr)]"><div><Logo inverse /><p className="mt-3 max-w-[30ch] text-sm">{BRAND.secondary}</p></div>{FOOT.map(([h, l]) => <nav key={h} aria-label={h}><h2 className="mb-3 text-sm font-semibold text-white">{h}</h2><ul className="space-y-2 text-sm">{l.map(([t, to]) => <li key={to}><Link to={to} className="hover:text-white hover:underline">{t}</Link></li>)}</ul></nav>)}</Wrap><Wrap className="border-t border-white/10 py-5 text-[13px]">Betwise supports decisions. It does not make them for you, and AI output can be wrong.</Wrap></footer>;
}
