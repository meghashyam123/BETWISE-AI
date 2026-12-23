import { ArrowRight, Boxes, Database, FlaskConical, LogIn, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { cloudStatus } from '@/ai/client';
import { Logo } from '@/components/logo';
import { Badge, Button, Card, Field, Input, Notice, Select } from '@/components/ui';
import { createWorkspace, db, setActiveWsId, useActiveWsId } from '@/db';
import { importWorkspace, MAX_BACKUP_BYTES, parseBackup } from '@/db/backup';
import { loadScenario, SCENARIOS } from '@/db/demo';
import { track, trackOnce } from '@/lib/track';
import { ago } from '@/lib/utils';
import { OBJECTIVES } from '@/engine/parse';

const schema = z.object({ name: z.string().trim().min(1, 'Give the workspace a name.').max(80), role: z.string(), industry: z.string().max(80), productType: z.string(), companySize: z.string(), objective: z.string(), challenge: z.string().max(300) });
type F = z.infer<typeof schema>;
const Q: [keyof F, string, string[] | null][] = [['role', 'Your role', ['Product manager', 'Founder', 'Growth', 'Designer or researcher', 'Engineering', 'Analyst', 'Other']], ['industry', 'Industry', null], ['productType', 'Type of product', ['B2B SaaS', 'Consumer app', 'Marketplace', 'E-commerce', 'Internal tool', 'Other']], ['companySize', 'Company size', ['Just me', '2 to 10', '11 to 50', '51 to 200', '201 to 1,000', 'Over 1,000']], ['objective', 'What matters most now', Object.entries(OBJECTIVES).map(([k, v]) => `${k}|${v.label}`)], ['challenge', 'Biggest challenge', null]];
export default function Start() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const active = useActiveWsId();
  const list = useLiveQuery(() => db.workspaces.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const [step, setStep] = useState<'pick' | 'new' | 'demo'>(sp.get('new') ? 'new' : sp.get('demo') ? 'demo' : 'pick');
  const [busy, setBusy] = useState('');
  const [auth, setAuth] = useState<string[] | null>(null);
  const [skipped, setSkipped] = useState(false);
  const form = useForm<F>({ resolver: zodResolver(schema), defaultValues: { name: 'My product', role: '', industry: '', productType: '', companySize: '', objective: '', challenge: '' } });
  useEffect(() => { void cloudStatus().then((s) => setAuth(s.features?.auth ?? [])); trackOnce('first_session_started'); document.title = 'Get started | Betwise AI'; }, []);
  const enter = (id: string, to = '/app') => { setActiveWsId(id); void nav(to); };
  const make = async (v: F, ask = true) => {
    const { name, ...profile } = v;
    const id = await createWorkspace({ name, profile: ask ? profile : {} });
    setActiveWsId(id);
    track('workspace_created'); if (ask) track('onboarding_completed');
    // Ask the browser not to clear this data under storage pressure. It may decline.
    void navigator.storage?.persist?.();
    void nav('/app/lab/new');
  };
  const demo = async (id: string) => { setBusy(id); try { enter(await loadScenario(id)); } catch { toast.error('The demo could not be created. Your browser may be blocking storage.'); } finally { setBusy(''); } };
  const auto = useRef(false);
  useEffect(() => { const d = sp.get('demo'); if (d && !auto.current && SCENARIOS.some((s) => s.id === d)) { auto.current = true; void demo(d); } }); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = async (f?: File) => { if (!f) return; try { if (f.size > MAX_BACKUP_BYTES) throw new Error('This file is larger than the 60 MB limit.'); enter(await importWorkspace(parseBackup(await f.text()))); toast.success('Workspace restored'); } catch (e) { toast.error(e instanceof Error ? e.message : 'That file could not be read.'); } };
  return (
    <div className="min-h-dvh bg-bg"><header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5"><Link to="/" aria-label="Betwise AI home"><Logo /></Link>{active && <Button variant="ghost" onClick={() => nav('/app')}>Back to workspace</Button>}</header>
      <main id="main" className="mx-auto max-w-5xl px-5 pb-16">
        {step === 'pick' && <><h1 className="text-[28px] font-semibold">Where do you want to start?</h1><p className="mt-1 max-w-[62ch] text-ink-2">No account and no payment details. Your work is saved in this browser.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <Card className="flex flex-col p-5"><Boxes className="size-5 text-accent-ink" aria-hidden /><h2 className="mt-3 font-semibold">Create my workspace</h2><p className="mt-1 flex-1 text-sm text-ink-2">Empty and private. Go straight to your first decision.</p><Button variant="primary" className="mt-4" onClick={() => setStep('new')}>Create workspace<ArrowRight /></Button></Card>
            <Card className="flex flex-col p-5"><FlaskConical className="size-5 text-teal-ink" aria-hidden /><h2 className="mt-3 font-semibold">Explore a sample</h2><p className="mt-1 flex-1 text-sm text-ink-2">A fictional company with decisions, feedback and results already filled in.</p><Button className="mt-4" onClick={() => setStep('demo')}>Choose a sample</Button></Card>
            <Card className="flex flex-col p-5"><LogIn className="size-5 text-ink-2" aria-hidden /><h2 className="mt-3 font-semibold">Sign in</h2><p className="mt-1 flex-1 text-sm text-ink-2">{auth?.length ? 'Back up workspaces to the cloud and share reports by link.' : 'Cloud sign-in is not set up on this site. Everything works without it.'}</p><Button className="mt-4" disabled={!auth?.length} onClick={() => nav('/sign-in')}>{auth === null ? 'Checking' : auth.length ? 'Sign in' : 'Setup required'}</Button></Card></div>
          {!!list.length && <section className="mt-10"><h2 className="mb-3 font-semibold">Workspaces in this browser</h2><ul className="divide-y divide-line rounded-xl border border-line bg-surface">{list.map((w) => <li key={w.id}><button type="button" onClick={() => enter(w.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted"><span className="flex-1 font-medium">{w.name}</span>{w.kind === 'demo' && <Badge tone="warn">sample</Badge>}<span className="text-[13px] text-ink-2">{ago(w.updatedAt)}</span></button></li>)}</ul></section>}
          <p className="mt-8 flex flex-wrap items-center gap-x-2 text-sm text-ink-2"><Upload className="size-4" aria-hidden />Have a backup? <label className="cursor-pointer font-medium text-accent-ink underline focus-within:outline-2 focus-within:outline-accent">Restore it from a file<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void restore(e.target.files?.[0])} /></label></p></>}
        {step === 'new' && <div className="mx-auto max-w-xl"><h1 className="text-[28px] font-semibold">Create your workspace</h1><p className="mt-1 text-ink-2">Only the name is needed. The rest helps word the analysis, and you can change it later.</p>
          <form className="mt-6 space-y-4" onSubmit={(e) => void form.handleSubmit((v) => make(v))(e)}><Field label="Workspace name" error={form.formState.errors.name?.message}><Input autoComplete="organization" {...form.register('name')} /></Field>
            {!skipped && <div className="grid gap-4 sm:grid-cols-2">{Q.map(([k, l, o]) => <Field key={k} label={<>{l} <span className="font-normal text-ink-2">(optional)</span></>} className={k === 'challenge' ? 'sm:col-span-2' : ''}>{o ? <Select {...form.register(k)}><option value="">Not saying</option>{o.map((x) => <option key={x} value={x.split('|')[0]}>{x.split('|').pop()}</option>)}</Select> : <Input {...form.register(k)} />}</Field>)}</div>}
            <Notice title="Saved in this browser">Workspaces live in this browser’s storage, on this device. Clearing site data removes them, so download a backup from Settings now and then.</Notice>
            <div className="flex flex-wrap gap-2"><Button type="submit" variant="primary">Create and add a decision</Button>{!skipped && <Button onClick={() => { setSkipped(true); void form.handleSubmit((v) => make(v, false))(); }}>Skip the questions</Button>}<Button variant="ghost" onClick={() => setStep('pick')}>Back</Button></div></form></div>}
        {step === 'demo' && <><h1 className="text-[28px] font-semibold">Choose a sample workspace</h1><p className="mt-1 max-w-[64ch] text-ink-2">The companies, customers and numbers are invented. Samples stay separate from your own work and you can reset them at any time.</p><div className="mt-6 grid gap-4 md:grid-cols-2">{SCENARIOS.map((s) => <Card key={s.id} className="flex flex-col p-5"><h2 className="font-semibold">{s.company}</h2><p className="text-[13px] text-ink-2">{s.blurb}</p><p className="mt-3 flex-1 text-sm">{s.problem}</p><p className="mt-3 flex items-center gap-1.5 text-[13px] text-ink-2"><Database className="size-3.5" aria-hidden />{s.count.toLocaleString()} synthetic feedback records</p><Button className="mt-4 self-start" variant={s.id === 'orbitflow' ? 'primary' : 'outline'} loading={busy === s.id} disabled={!!busy} onClick={() => void demo(s.id)}>Open {s.company}</Button></Card>)}</div><Button variant="ghost" className="mt-6" onClick={() => setStep('pick')}>Back</Button></>}
      </main></div>
  );
}
