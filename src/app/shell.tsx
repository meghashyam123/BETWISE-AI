import { Bell, ChevronDown, ChevronRight, ChevronsUpDown, FlaskConical, LogOut, Menu as MenuIcon, Moon, PanelLeft, Plus, RotateCcw, Search, Sun, UserRound } from 'lucide-react';
import { Command } from 'cmdk';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dialog as DG } from 'radix-ui';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { AiModeButton, ConsentHost } from '@/components/ai';
import { Logo, Mark } from '@/components/logo';
import { Badge, Button, Confirm, IconButton, Menu, PageSkeleton, Pop } from '@/components/ui';
import { ErrorBoundary } from '@/components/error';
import { db, setActiveWsId, update, useActiveWsId, useRow, useRows, useWorkspace } from '@/db';
import { resetScenario } from '@/db/demo';
import { setPrefs, usePrefs } from '@/lib/prefs';
import { ago, cn, setLocale } from '@/lib/utils';
import { ALL_NAV, NAV } from './nav';

export function Shell() {
  const ws = useWorkspace();
  const id = useActiveWsId();
  const prefs = usePrefs();
  const [drawer, setDrawer] = useState(false);
  const [cmd, setCmd] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd((o) => !o); }
      else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '/') { e.preventDefault(); setCmd(true); }
        if (e.key === 'n') { e.preventDefault(); void nav('/app/lab/new'); }
        if (e.key === '[') setPrefs({ sidebar: !prefs.sidebar });
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [nav, prefs.sidebar]);
  if (!id || ws === null) {
    // The founder dashboard shows server totals, so it must open in a browser that has no workspace.
    if (loc.pathname.replace(/\/$/, '') !== '/app/founder') return <Navigate to="/app/start" replace />;
    return <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1240px] px-4 py-6 outline-none sm:px-7 sm:py-8"><Link to="/" aria-label="Betwise AI home" className="mb-8 inline-flex"><Logo /></Link><ErrorBoundary><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></ErrorBoundary></main>;
  }
  if (!ws) return <div className="p-8"><PageSkeleton /></div>;
  setLocale(ws.currency, ws.timezone);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-accent-strong focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <aside className={cn('no-print sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-surface transition-[width] lg:block', prefs.sidebar ? 'w-60' : 'w-[60px]')}><Sidebar mini={!prefs.sidebar} /></aside>
      <DG.Root open={drawer} onOpenChange={setDrawer}><DG.Portal><DG.Overlay className="anim-fade fixed inset-0 z-40 bg-navy/45 lg:hidden" /><DG.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-72 max-w-[86vw] bg-surface shadow-pop lg:hidden"><DG.Title className="sr-only">Navigation</DG.Title><Sidebar /></DG.Content></DG.Portal></DG.Root>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur sm:px-5">
          <Button size="icon" variant="ghost" aria-label="Open navigation" className="lg:hidden" onClick={() => setDrawer(true)}><MenuIcon /></Button>
          <IconButton label="Collapse sidebar ([)" className="hidden lg:inline-flex" onClick={() => setPrefs({ sidebar: !prefs.sidebar })}><PanelLeft /></IconButton>
          <Crumbs />
          <div className="ml-auto flex items-center gap-1.5">
            <Button size="sm" onClick={() => setCmd(true)} className="text-ink-2 md:w-52 md:justify-start"><Search /><span className="flex-1 text-left max-md:sr-only">Search</span><kbd className="hidden rounded border border-line px-1 text-[11px] md:inline">Ctrl K</kbd></Button>
            <AiModeButton />
            <Bells />
            <Menu trigger={<Button size="icon-sm" variant="ghost" aria-label="Profile and preferences"><UserRound /></Button>} items={[
              { label: ws.profile.name || 'Profile settings', icon: UserRound, onSelect: () => nav('/app/settings') },
              { label: document.documentElement.classList.contains('dark') ? 'Light theme' : 'Dark theme', icon: document.documentElement.classList.contains('dark') ? Sun : Moon, onSelect: () => setPrefs({ theme: document.documentElement.classList.contains('dark') ? 'light' : 'dark' }) },
              { label: 'Keyboard shortcuts', icon: Search, onSelect: () => toast('Ctrl or Cmd K: search. N: new decision. /: search. [: collapse sidebar.', { duration: 8000 }) },
              { label: 'Back to website', icon: LogOut, onSelect: () => nav('/') },
            ]} />
          </div>
        </header>
        {ws.kind === 'demo' && <DemoBar id={ws.id} name={ws.name} />}
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 outline-none sm:px-7 sm:py-8"><ErrorBoundary key={loc.pathname}><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></ErrorBoundary></main>
      </div>
      <Palette open={cmd} set={setCmd} />
      <ConsentHost />
    </div>
  );
}
function DemoBar({ id, name }: { id: string; name: string }) {
  const nav = useNavigate();
  const [busy, set] = useState(false);
  return (
    <div className="no-print flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-warn-soft px-4 py-2 text-[13px] sm:px-7">
      <FlaskConical aria-hidden className="size-4 text-warn" /><p className="min-w-[180px] flex-1"><strong>{name}.</strong> Every customer, number and quote here is fictional.</p>
      <Confirm danger={false} action="Reset demo" title="Reset this demo?" body="Your changes in this demo workspace are discarded and the original synthetic data is restored. Personal workspaces are not affected." onConfirm={() => { set(true); void resetScenario(id).then((n) => { setActiveWsId(n); nav('/app'); toast.success('Demo restored'); }).finally(() => set(false)); }} trigger={<Button size="sm" loading={busy}><RotateCcw />Reset Demo</Button>} />
      <Button size="sm" onClick={() => nav('/app/start?new=1')}>Start my own workspace</Button>
    </div>
  );
}
function Sidebar({ mini }: { mini?: boolean }) {
  const prefs = usePrefs();
  const nav = useNavigate();
  const loc = useLocation();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4"><Link to="/app" aria-label="Betwise AI overview">{mini ? <Mark /> : <Logo />}</Link></div>
      <div className="space-y-2 px-3 pb-2">{!mini && <WorkspacePicker />}<Button variant="primary" className="w-full" size={mini ? 'icon' : 'md'} aria-label={mini ? 'New decision' : undefined} onClick={() => nav('/app/lab/new')}><Plus />{!mini && 'New Decision'}</Button></div>
      <nav aria-label="Application" className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => {
          const here = g.items.some((i) => (i.to === '/app' ? loc.pathname === '/app' : loc.pathname.startsWith(i.to)));
          const shut = prefs.collapsed.includes(g.group) && !here;
          return (
            <div key={g.group} className="mt-3">
              {!mini && <button type="button" aria-expanded={!shut} onClick={() => setPrefs({ collapsed: shut ? prefs.collapsed.filter((x) => x !== g.group) : [...prefs.collapsed, g.group] })} className="flex w-full items-center justify-between rounded px-2 py-1 text-xs font-medium text-ink-2 hover:text-ink">{g.group}{shut ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}</button>}
              {(!shut || mini) && <ul>{g.items.map((i) => <li key={i.to}><NavLink to={i.to} end={i.to === '/app'} title={mini ? i.label : undefined} aria-label={mini ? i.label : undefined} className={({ isActive }) => cn('flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13.5px] text-ink-2 hover:bg-muted hover:text-ink', isActive && 'bg-accent-soft font-medium text-accent-ink hover:bg-accent-soft hover:text-accent-ink', mini && 'justify-center px-0')}><i.icon aria-hidden className="size-4 shrink-0" />{!mini && i.label}</NavLink></li>)}</ul>}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
function WorkspacePicker() {
  const all = useLiveQuery(() => db.workspaces.toArray(), []) ?? [];
  const id = useActiveWsId();
  const nav = useNavigate();
  const cur = all.find((w) => w.id === id);
  return <Menu align="start" trigger={<Button className="w-full justify-between"><span className="truncate">{cur?.name ?? 'Workspace'}</span><ChevronsUpDown className="text-ink-2" /></Button>} items={[...all.map((w) => ({ label: w.name, checked: w.id === id, onSelect: () => { setActiveWsId(w.id); nav('/app'); } })), { label: '', separator: true }, { label: 'New workspace or demo', icon: Plus, onSelect: () => nav('/app/start') }]} />;
}
function Crumbs() {
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  const page = ALL_NAV.find((n) => n.to === `/app/${parts[1] ?? ''}`.replace(/\/$/, ''));
  const isDecision = parts[1] === 'lab' || parts[1] === 'boardroom';
  const d = useRow('decisions', isDecision && parts[2] !== 'new' ? parts[2] : undefined);
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 sm:block"><ol className="flex items-center gap-1.5 text-[13px] text-ink-2">
      <li><Link to="/app" className="hover:text-ink">Workspace</Link></li>
      {page && page.to !== '/app' && <><li aria-hidden>/</li><li className="truncate">{parts[2] ? <Link to={page.to} className="hover:text-ink">{page.label}</Link> : <span aria-current="page" className="text-ink">{page.label}</span>}</li></>}
      {parts[2] && <><li aria-hidden>/</li><li aria-current="page" className="max-w-[24ch] truncate text-ink">{parts[2] === 'new' ? 'New' : (d?.title ?? 'Details')}</li></>}
    </ol></nav>
  );
}
function Bells() {
  const rows = useRows('notifications');
  const unread = rows.filter((r) => !r.read);
  const nav = useNavigate();
  return (
    <Pop trigger={<Button size="icon-sm" variant="ghost" aria-label={`Notifications, ${unread.length} unread`} className="relative"><Bell />{!!unread.length && <span aria-hidden className="absolute right-1 top-1 size-2 rounded-full bg-[#dc2626]" />}</Button>}>
      <p className="px-1 pb-2 text-sm font-semibold">Notifications</p>
      {rows.length ? <ul className="max-h-80 overflow-y-auto">{rows.slice(0, 8).map((n) => <li key={n.id}><button type="button" onClick={() => { void update('notifications', n.id, { read: 1 }); nav(n.href); }} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-muted"><span className="flex justify-between gap-2 text-[13px] font-medium">{n.title}{!n.read && <Badge tone="accent">New</Badge>}</span><span className="block text-xs text-ink-2">{n.body} {ago(n.createdAt)}</span></button></li>)}</ul> : <p className="px-1 text-[13px] text-ink-2">Nothing yet. You will see approvals, imports and launch dates here.</p>}
      <Link to="/app/notifications" className="mt-2 block px-1 text-[13px] text-accent-ink underline-offset-2 hover:underline">See all</Link>
    </Pop>
  );
}
function Palette({ open, set }: { open: boolean; set: (b: boolean) => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const id = useActiveWsId();
  const data = useLiveQuery(async () => {
    if (!open || !id) return [];
    const get = async <R extends { title: string; id: string }>(t: 'decisions' | 'opportunities' | 'prds' | 'experiments' | 'roadmap', kind: string, href: (r: R) => string) => ((await db.table(t).where('wsId').equals(id).toArray()) as R[]).map((r) => ({ id: r.id, title: r.title, kind, href: href(r) }));
    return (await Promise.all([get('decisions', 'Decision', (r) => `/app/lab/${r.id}`), get('opportunities', 'Opportunity', (r) => `/app/opportunities?id=${r.id}`), get('prds', 'PRD', (r) => `/app/prd/${r.id}`), get('experiments', 'Experiment', (r) => `/app/experiments/${r.id}`), get('roadmap', 'Roadmap', () => '/app/roadmap')])).flat();
  }, [open, id]) ?? [];
  const go = (to: string) => { set(false); setQ(''); void nav(to); };
  const item = 'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm data-[selected=true]:bg-muted [&_svg]:size-4 [&_svg]:text-ink-2';
  const group = '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2';
  const pages = useMemo(() => ALL_NAV, []);
  return (
    <DG.Root open={open} onOpenChange={set}><DG.Portal><DG.Overlay className="anim-fade fixed inset-0 z-[80] bg-navy/45 dark:bg-black/60" />
      <DG.Content aria-describedby={undefined} className="anim-pop fixed left-1/2 top-[12vh] z-[80] w-[calc(100vw-24px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-raised shadow-pop"><DG.Title className="sr-only">Search and commands</DG.Title>
        <Command label="Search and commands"><Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search your work, or jump to a page" className="h-12 w-full border-b border-line bg-transparent px-4 text-[15px] outline-none placeholder:text-ink-2" />
          <Command.List className="max-h-[56vh] overflow-y-auto p-1.5"><Command.Empty className="px-3 py-6 text-sm text-ink-2">Nothing found for “{q}”.</Command.Empty>
            <Command.Group heading="Actions" className={group}><Command.Item className={item} onSelect={() => go('/app/lab/new')}><Plus />New decision</Command.Item><Command.Item className={item} value={`ask ${q}`} onSelect={() => go(`/app/ask${q ? `?q=${encodeURIComponent(q)}` : ''}`)}><Search />Ask Betwise{q && `: “${q}”`}</Command.Item></Command.Group>
            {!!data.length && <Command.Group heading="Your work" className={group}>{data.slice(0, 200).map((d) => <Command.Item key={d.id} value={`${d.title} ${d.kind} ${d.id}`} className={item} onSelect={() => go(d.href)}><span className="flex-1 truncate">{d.title}</span><span className="text-xs text-ink-2">{d.kind}</span></Command.Item>)}</Command.Group>}
            <Command.Group heading="Pages" className={group}>{pages.map((n) => <Command.Item key={n.to} value={`${n.label} ${n.words ?? ''}`} className={item} onSelect={() => go(n.to)}><n.icon />{n.label}</Command.Item>)}</Command.Group>
          </Command.List></Command></DG.Content></DG.Portal></DG.Root>
  );
}
