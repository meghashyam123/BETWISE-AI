import { cva, type VariantProps } from 'class-variance-authority';
import { AlertDialog as AD, Dialog as DG, DropdownMenu as DM, Popover as PO, Switch as SW, Tabs as TB, Tooltip as TT } from 'radix-ui';
import { Check, ChevronDown, CircleAlert, Info, LoaderCircle, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

export const buttonStyles = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-accent-strong text-white hover:bg-[#4338ca] dark:hover:bg-[#6761f0]',
        dark: 'bg-navy text-white hover:bg-[#1b2740] dark:bg-ink dark:text-bg dark:hover:bg-white',
        outline: 'border border-line bg-surface text-ink hover:bg-muted',
        ghost: 'text-ink-2 hover:bg-muted hover:text-ink',
        danger: 'bg-[#dc2626] text-white hover:bg-[#b91c1c]',
        soft: 'bg-accent-soft text-accent-ink hover:brightness-97 dark:hover:brightness-125',
      },
      size: { sm: 'h-8 px-2.5 text-[13px]', md: 'h-9 px-3.5 text-sm', lg: 'h-11 px-5 text-[15px]', icon: 'size-9', 'icon-sm': 'size-7 rounded-md' },
    },
    defaultVariants: { variant: 'outline', size: 'md' },
  },
);
type BV = VariantProps<typeof buttonStyles>;
export function Button({ variant, size, className, loading, children, ...p }: ComponentProps<'button'> & BV & { loading?: boolean }) {
  return (
    <button type="button" {...p} disabled={p.disabled || loading} aria-busy={loading || undefined} className={cn(buttonStyles({ variant, size }), className)}>
      {loading && <LoaderCircle className="animate-spin" />}
      {children}
    </button>
  );
}
export function LinkButton({ variant, size, className, ...p }: ComponentProps<typeof Link> & BV) {
  return <Link {...p} className={cn(buttonStyles({ variant, size }), className)} />;
}
export function IconButton({ label, size = 'icon-sm', variant = 'ghost', ...p }: ComponentProps<'button'> & BV & { label: string }) {
  return (
    <Tip text={label}>
      <Button aria-label={label} size={size} variant={variant} {...p} />
    </Tip>
  );
}
export const Card = ({ className, ...p }: ComponentProps<'section'>) => <section {...p} className={cn('rounded-xl border border-line bg-surface shadow-card', className)} />;
export function Panel({ title, sub, actions, children, className, bodyClass, id }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; id?: string }) {
  return (
    <Card className={className} id={id}>
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 max-w-prose text-[13px] text-ink-2">{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      </header>
      <div className={cn('px-5 pb-5 pt-3', bodyClass)}>{children}</div>
    </Card>
  );
}
type Tone = 'neutral' | 'accent' | 'teal' | 'ok' | 'warn' | 'bad';
const TONES: Record<Tone, string> = { neutral: 'bg-muted text-ink-2', accent: 'bg-accent-soft text-accent-ink', teal: 'bg-teal-soft text-teal-ink', ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad' };
export const Badge = ({ tone = 'neutral', className, children, ...p }: ComponentProps<'span'> & { tone?: Tone }) => (
  <span {...p} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium [&_svg]:size-3', TONES[tone], className)}>{children}</span>
);
export type Origin = 'user' | 'template' | 'ai' | 'calculated' | 'synthetic' | 'verified' | 'hypothetical' | 'rules';
const ORIGIN: Record<Origin, [string, Tone, string]> = {
  user: ['You entered', 'neutral', 'Information a person typed or confirmed.'],
  template: ['Rule of thumb', 'warn', 'A generic starting value for this kind of work. It is not evidence about your product.'],
  ai: ['AI suggestion', 'accent', 'Written by a language model. Check it before relying on it.'],
  calculated: ['Calculated', 'teal', 'Computed by a fixed formula from the inputs shown.'],
  rules: ['Rules-based', 'teal', 'Produced by fixed checks on your inputs. No AI was used.'],
  synthetic: ['Synthetic', 'warn', 'Fictional demonstration data.'],
  verified: ['Sourced', 'ok', 'Has a source link and a retrieval date.'],
  hypothetical: ['Hypothetical', 'warn', 'An estimate that has not been tested.'],
};
export function OriginTag({ kind }: { kind: Origin }) {
  const [label, tone, tip] = ORIGIN[kind];
  return <Tip tap text={tip}><Badge tone={tone} tabIndex={0} className="cursor-help">{label}</Badge></Tip>;
}

/** With `tap`, a press also opens it. Touch screens have no hover, so help that exists only in a tip needs this. */
export function Tip({ text, children, tap }: { text: ReactNode; children: ReactNode; tap?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <TT.Root delayDuration={250} open={open} onOpenChange={setOpen}>
      <TT.Trigger asChild {...(tap && { onPointerDown: (e) => e.preventDefault(), onClick: (e) => { e.preventDefault(); setOpen(true); } })}>{children}</TT.Trigger>
      <TT.Portal><TT.Content sideOffset={6} collisionPadding={8} className="anim-fade z-[90] max-w-[280px] rounded-lg bg-navy px-2.5 py-1.5 text-xs leading-snug text-white shadow-pop dark:border dark:border-line dark:bg-raised">{text}</TT.Content></TT.Portal>
    </TT.Root>
  );
}
export const TipProvider = TT.Provider;
export const Hint = ({ text }: { text: ReactNode }) => <Tip tap text={text}><button type="button" aria-label="More information" className="inline-grid size-5 place-items-center rounded text-ink-2 hover:text-ink"><Info className="size-3.5" /></button></Tip>;

const field = 'w-full rounded-lg border border-line-strong/60 bg-surface px-3 text-sm text-ink placeholder:text-ink-2/80 hover:border-line-strong disabled:opacity-60';
export const Input = ({ className, ...p }: ComponentProps<'input'>) => <input {...p} className={cn(field, 'h-9', className)} />;
export const Textarea = ({ className, ...p }: ComponentProps<'textarea'>) => <textarea rows={3} {...p} className={cn(field, 'resize-y py-2 leading-relaxed', className)} />;
export const Select = ({ className, children, ...p }: ComponentProps<'select'>) => (
  <span className={cn('relative inline-block w-full', className)}>
    <select {...p} className={cn(field, 'h-9 appearance-none pr-8')}>{children}</select>
    <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-2.5 size-4 text-ink-2" />
  </span>
);
export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-[13px] font-medium">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-xs text-bad">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-2">{hint}</span> : null}
    </label>
  );
}
/** Text field that saves 400 ms after typing stops, and on blur. */
export function AutoText({ value, onSave, multiline, className, onState, ...p }: { value: string; onSave: (v: string) => void; multiline?: boolean; className?: string; onState?: (s: 'saving' | 'saved') => void } & Omit<ComponentProps<'textarea'>, 'value' | 'onChange'>) {
  const [v, set] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(v);
  const dirty = useRef(false);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => { if (!dirty.current) { set(value); latest.current = value; } }, [value]);
  const flush = () => { clearTimeout(timer.current); if (dirty.current) { dirty.current = false; save.current(latest.current); onState?.('saved'); } };
  // Flush pending text when the field unmounts, so navigation never loses typing.
  useEffect(() => () => { clearTimeout(timer.current); if (dirty.current) save.current(latest.current); }, []);
  const change = (x: string) => { set(x); latest.current = x; dirty.current = true; onState?.('saving'); clearTimeout(timer.current); timer.current = setTimeout(flush, 400); };
  return multiline ? <Textarea {...p} className={className} value={v} onChange={(e) => change(e.target.value)} onBlur={flush} /> : <Input {...(p as unknown as ComponentProps<'input'>)} className={className} value={v} onChange={(e) => change(e.target.value)} onBlur={flush} />;
}
/** Numeric input that tolerates partial typing, reports only valid numbers, and explains invalid ones. */
export function NumberInput({ value, onChange, min, max, step, pct, className, label, prefix }: { value: number | null; onChange: (n: number) => void; min?: number; max?: number; step?: number; pct?: boolean; className?: string; label: string; prefix?: string }) {
  const show = (n: number | null) => (n === null || !Number.isFinite(n) ? '' : String(+(pct ? n * 100 : n).toFixed(6)));
  const [s, set] = useState(show(value));
  const [err, setErr] = useState('');
  const focused = useRef(false);
  const id = useId();
  useEffect(() => { if (!focused.current) { set(show(value)); setErr(''); } }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (t: string) => {
    set(t);
    const raw = Number(t);
    if (t.trim() === '' || !Number.isFinite(raw)) return setErr('Enter a number');
    const n = pct ? raw / 100 : raw;
    if (min !== undefined && n < min - 1e-12) return setErr(`Minimum ${show(min)}${pct ? '%' : ''}`);
    if (max !== undefined && n > max + 1e-12) return setErr(`Maximum ${show(max)}${pct ? '%' : ''}`);
    setErr('');
    onChange(n);
  };
  return (
    <span className={cn('relative block', className)}>
      {prefix && <span aria-hidden className="absolute left-2.5 top-2 text-sm text-ink-2">{prefix}</span>}
      <input aria-label={label} aria-invalid={!!err} aria-describedby={err ? id : undefined} inputMode="decimal" value={s} step={step} onFocus={() => (focused.current = true)} onBlur={() => { focused.current = false; if (err) { set(show(value)); setErr(''); } }} onChange={(e) => change(e.target.value)} className={cn(field, 'h-9 tabular-nums', prefix && 'pl-6', pct && 'pr-7', err && 'border-bad')} />
      {pct && <span aria-hidden className="absolute right-2.5 top-2 text-sm text-ink-2">%</span>}
      {err && <span id={id} role="alert" className="absolute left-0 top-full z-10 mt-0.5 rounded bg-bad-soft px-1.5 py-0.5 text-xs text-bad">{err}</span>}
    </span>
  );
}
export function Range({ label, value, onChange, min, max, step, format }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step: number; format: (n: number) => string }) {
  return (
    <label className="block">
      <span className="flex justify-between gap-3 text-[13px]"><span className="font-medium">{label}</span><span className="tabular-nums text-ink-2">{format(value)}</span></span>
      <input type="range" style={{ '--fill': `${((value - min) / (max - min || 1)) * 100}%` } as CSSProperties} min={min} max={max} step={step} value={value} aria-valuetext={format(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div><label htmlFor={id} className="text-sm font-medium">{label}</label>{hint && <p className="max-w-prose text-[13px] text-ink-2">{hint}</p>}</div>
      <SW.Root id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-accent-strong disabled:opacity-50">
        <SW.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-[18px]" />
      </SW.Root>
    </div>
  );
}

export function Modal({ open, onOpenChange, title, description, children, wide, footer }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children?: ReactNode; wide?: boolean; footer?: ReactNode }) {
  return (
    <DG.Root open={open} onOpenChange={onOpenChange}>
      <DG.Portal>
        <DG.Overlay className="anim-fade fixed inset-0 z-50 bg-navy/45 dark:bg-black/60" />
        <DG.Content {...(description ? {} : { 'aria-describedby': undefined })} className={cn('anim-pop fixed left-1/2 top-1/2 z-50 flex max-h-[88dvh] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line bg-surface shadow-pop', wide ? 'max-w-3xl' : 'max-w-lg')}>
          <header className="flex items-start justify-between gap-4 px-5 pt-5">
            <div><DG.Title className="text-base font-semibold">{title}</DG.Title>{description && <DG.Description className="mt-1 text-[13px] text-ink-2">{description}</DG.Description>}</div>
            <DG.Close asChild><Button size="icon-sm" variant="ghost" aria-label="Close"><X /></Button></DG.Close>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
        </DG.Content>
      </DG.Portal>
    </DG.Root>
  );
}
export function Confirm({ trigger, title, body, action = 'Delete', onConfirm, danger = true }: { trigger: ReactNode; title: string; body: string; action?: string; onConfirm: () => void; danger?: boolean }) {
  return (
    <AD.Root>
      <AD.Trigger asChild>{trigger}</AD.Trigger>
      <AD.Portal>
        <AD.Overlay className="anim-fade fixed inset-0 z-[60] bg-navy/45 dark:bg-black/60" />
        <AD.Content className="anim-pop fixed left-1/2 top-1/2 z-[60] w-[calc(100vw-24px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-surface p-5 shadow-pop">
          <AD.Title className="text-base font-semibold">{title}</AD.Title>
          <AD.Description className="mt-1.5 text-sm text-ink-2">{body}</AD.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AD.Cancel asChild><Button>Cancel</Button></AD.Cancel>
            <AD.Action asChild><Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{action}</Button></AD.Action>
          </div>
        </AD.Content>
      </AD.Portal>
    </AD.Root>
  );
}
export interface MenuItem { label: string; icon?: LucideIcon; onSelect?: () => void; disabled?: string; danger?: boolean; checked?: boolean; separator?: boolean }
export function Menu({ trigger, items, align = 'end' }: { trigger: ReactNode; items: MenuItem[]; align?: 'start' | 'end' }) {
  return (
    <DM.Root>
      <DM.Trigger asChild>{trigger}</DM.Trigger>
      <DM.Portal>
        <DM.Content align={align} sideOffset={6} collisionPadding={8} className="anim-pop z-[70] max-h-[70dvh] min-w-52 overflow-y-auto rounded-xl border border-line bg-raised p-1 shadow-pop">
          {items.map((i, n) => i.separator ? <DM.Separator key={n} className="my-1 h-px bg-line" /> : (
            <DM.Item key={n} disabled={!!i.disabled} onSelect={i.onSelect} className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60', i.danger && 'text-bad')}>
              {i.icon && <i.icon aria-hidden className="size-4 text-ink-2" />}
              <span className="flex-1">{i.label}{i.disabled && <span className="block text-xs text-ink-2">{i.disabled}</span>}</span>
              {i.checked && <Check aria-label="Selected" className="size-4 text-accent-ink" />}
            </DM.Item>
          ))}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
export function Pop({ trigger, children, className }: { trigger: ReactNode; children: ReactNode; className?: string }) {
  return (
    <PO.Root>
      <PO.Trigger asChild>{trigger}</PO.Trigger>
      <PO.Portal><PO.Content align="end" sideOffset={8} collisionPadding={8} className={cn('anim-pop z-[70] w-80 rounded-xl border border-line bg-raised p-3 shadow-pop', className)}>{children}</PO.Content></PO.Portal>
    </PO.Root>
  );
}
export function Tabs({ tabs, value, onChange, children }: { tabs: { id: string; label: ReactNode; badge?: ReactNode }[]; value: string; onChange: (v: string) => void; children?: ReactNode }) {
  return (
    <TB.Root value={value} onValueChange={onChange}>
      <TB.List className="mb-5 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t) => (
          <TB.Trigger key={t.id} value={t.id} className="-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink data-[state=active]:border-accent-strong data-[state=active]:text-ink">
            {t.label}{t.badge !== undefined && t.badge !== 0 && <span className="rounded bg-muted px-1.5 text-xs tabular-nums">{t.badge}</span>}
          </TB.Trigger>
        ))}
      </TB.List>
      {children !== undefined && <TB.Content value={value} className="outline-none">{children}</TB.Content>}
    </TB.Root>
  );
}
export function Segmented<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: { id: V; label: string; icon?: LucideIcon }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-muted p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={cn('flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium text-ink-2 hover:text-ink', value === o.id && 'bg-surface text-ink shadow-card')}>
          {o.icon && <o.icon aria-hidden className="size-3.5" />}{o.label}
        </button>
      ))}
    </div>
  );
}
export function Empty({ icon: I, title, body, action }: { icon: LucideIcon; title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1 rounded-xl border border-dashed border-line-strong/60 px-6 py-8">
      <I aria-hidden className="mb-2 size-5 text-ink-2" />
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <p className="max-w-prose text-sm text-ink-2">{body}</p>
      {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
export function Notice({ tone = 'neutral', title, children, action }: { tone?: Tone; title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : undefined} className={cn('flex flex-wrap items-start gap-x-3 gap-y-2 rounded-xl px-4 py-3 text-[13px]', TONES[tone], tone === 'neutral' && 'text-ink')}>
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-[200px] flex-1">{title && <p className="font-semibold">{title}</p>}{children && <div className="text-ink">{children}</div>}</div>
      {action}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-lg bg-muted', className)} />;
export const PageSkeleton = () => <div role="status" aria-label="Loading" className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;
export function Meter({ value, tone = 'accent', label }: { value: number; tone?: 'accent' | 'ok' | 'warn' | 'bad'; label: string }) {
  const c = { accent: 'bg-accent', ok: 'bg-[#16a34a]', warn: 'bg-[#d97706]', bad: 'bg-[#dc2626]' }[tone];
  const v = Math.min(1, Math.max(0, value));
  return <div role="meter" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full transition-[width]', c)} style={{ width: `${v * 100}%` }} /></div>;
}
export function Stat({ label, value, sub, hint }: { label: ReactNode; value: ReactNode; sub?: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-0.5 text-[13px] text-ink-2">{label}{hint && <Hint text={hint} />}</p>
      <p className="mt-0.5 truncate text-[22px] font-semibold leading-tight tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-2">{sub}</p>}
    </div>
  );
}
export interface Col<R> { key: string; label: string; render?: (r: R) => ReactNode; sort?: (r: R) => string | number; align?: 'right'; className?: string }
export function DataTable<R extends { id: string }>({ rows, cols, pageSize = 25, onRow, caption, empty = 'Nothing matches these filters.', search }: { rows: R[]; cols: Col<R>[]; pageSize?: number; onRow?: (r: R) => void; caption: string; empty?: string; search?: (r: R) => string }) {
  const [sort, setSort] = useState<{ k: string; d: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  let list = q && search ? rows.filter((r) => search(r).toLowerCase().includes(q.toLowerCase())) : rows;
  const c = sort && cols.find((x) => x.key === sort.k);
  if (c?.sort) list = [...list].sort((a, b) => { const x = c.sort!(a), y = c.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * sort!.d; });
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  const p = Math.min(page, pages - 1);
  return (
    <div>
      {search && <Input aria-label={`Search ${caption}`} placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="mb-3 max-w-xs" />}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full text-left text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead><tr className="border-b border-line text-ink-2">
            {cols.map((x) => (
              <th key={x.key} scope="col" aria-sort={sort?.k === x.key ? (sort.d === 1 ? 'ascending' : 'descending') : undefined} className={cn('whitespace-nowrap py-2 pr-4 font-medium', x.align === 'right' && 'text-right', x.className)}>
                {x.sort ? <button type="button" className="hover:text-ink" onClick={() => setSort((s) => (s?.k === x.key ? (s.d === 1 ? { k: x.key, d: -1 } : null) : { k: x.key, d: 1 }))}>{x.label}{sort?.k === x.key ? (sort.d === 1 ? ' ↑' : ' ↓') : ''}</button> : x.label}
              </th>
            ))}
          </tr></thead>
          <tbody>
            {list.slice(p * pageSize, (p + 1) * pageSize).map((r) => (
              <tr key={r.id} onClick={onRow && ((e) => { if (!(e.target as HTMLElement).closest('button,a,input,select')) onRow(r); })} className={cn('border-b border-line last:border-0', onRow && 'cursor-pointer hover:bg-muted/60')}>
                {cols.map((x) => <td key={x.key} className={cn('py-2.5 pr-4 align-top', x.align === 'right' && 'text-right tabular-nums', x.className)}>{x.render ? x.render(r) : String((r as Record<string, unknown>)[x.key] ?? '')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="py-6 text-sm text-ink-2">{empty}</p>}
      </div>
      {pages > 1 && <div className="mt-3 flex items-center justify-between text-[13px] text-ink-2"><span>{p * pageSize + 1} to {Math.min(list.length, (p + 1) * pageSize)} of {list.length.toLocaleString()}</span><span className="flex gap-1.5"><Button size="sm" disabled={!p} onClick={() => setPage(p - 1)}>Previous</Button><Button size="sm" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Next</Button></span></div>}
    </div>
  );
}
export const PageHead = ({ title, sub, actions, crumb }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; crumb?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div className="min-w-0 flex-1 basis-80">{crumb}<h1 className="text-[24px] font-semibold leading-tight">{title}</h1>{sub && <p className="mt-1 max-w-[68ch] text-sm text-ink-2">{sub}</p>}</div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
