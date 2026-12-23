import { useId, useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, LabelList } from 'recharts';
import { cn } from '@/lib/utils';

export const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
export const STATUS = { ok: '#16a34a', warn: '#d97706', bad: '#dc2626', mid: 'var(--line-strong)' };
const tick = { fill: 'var(--ink-2)', fontSize: 12 };
type D = Record<string, string | number | null>;
type F = (n: number) => string;
const box = { background: 'var(--raised)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12, color: 'var(--ink)', boxShadow: 'var(--shadow-lg)' };

/** Every chart carries a text summary and a table view of the same numbers. */
export function ChartFrame({ summary, head, rows, children, height = 240 }: { summary: string; head: string[]; rows: (string | number)[][]; children: ReactNode; height?: number }) {
  const [table, set] = useState(false);
  const id = useId();
  return (
    <figure aria-describedby={id}>
      <figcaption id={id} className="sr-only">{summary}</figcaption>
      {table ? (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <div className="overflow-auto" style={{ maxHeight: height }} tabIndex={0} role="region" aria-label="Chart data">
          <table className="w-full text-left text-xs"><thead><tr>{head.map((h) => <th key={h} scope="col" className="border-b border-line py-1.5 pr-3 font-medium text-ink-2">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-line py-1.5 pr-3 tabular-nums">{c}</td>)}</tr>)}</tbody></table>
        </div>
      ) : <div aria-hidden style={{ height }}>{children}</div>}
      <button type="button" onClick={() => set(!table)} className="mt-1 text-xs text-ink-2 underline-offset-2 hover:text-ink hover:underline">{table ? 'Show chart' : 'Show data table'}</button>
    </figure>
  );
}
const cells = (data: D[], x: string, ys: { key: string }[], f: F) => data.map((d) => [String(d[x]), ...ys.map((y) => (d[y.key] === null || d[y.key] === undefined ? '–' : f(Number(d[y.key]))))]);

export function Lines({ data, x, ys, f = String, height, summary, zero, refY, area }: { data: D[]; x: string; ys: { key: string; label: string; color?: string; dash?: boolean }[]; f?: F; height?: number; summary: string; zero?: boolean; refY?: { v: number; label: string }; area?: boolean }) {
  const C = area ? AreaChart : LineChart;
  return (
    <ChartFrame summary={summary} height={height} head={['', ...ys.map((y) => y.label)]} rows={cells(data, x, ys, f)}>
      <ResponsiveContainer><C data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey={x} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={24} />
        <YAxis tick={tick} tickLine={false} axisLine={false} width={56} tickFormatter={f} domain={zero ? [0, 'auto'] : ['auto', 'auto']} />
        <Tooltip contentStyle={box} formatter={(v) => f(Number(v))} />
        {ys.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: 'var(--ink-2)' }}>{v}</span>} />}
        {refY && <ReferenceLine y={refY.v} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: refY.label, fontSize: 11, fill: 'var(--ink-2)', position: 'insideTopLeft' }} />}
        {ys.map((y, i) => area
          ? <Area key={y.key} dataKey={y.key} name={y.label} stroke={y.color ?? SERIES[i]} fill={y.color ?? SERIES[i]} fillOpacity={0.1} strokeWidth={2} isAnimationActive={false} />
          : <Line key={y.key} dataKey={y.key} name={y.label} stroke={y.color ?? SERIES[i]} strokeWidth={2} strokeDasharray={y.dash ? '5 4' : undefined} dot={data.length < 3} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} connectNulls />)}
      </C></ResponsiveContainer>
    </ChartFrame>
  );
}
export function Columns({ data, x, ys, f = String, height, summary, stacked, colorBy, onPick }: { data: D[]; x: string; ys: { key: string; label: string; color?: string }[]; f?: F; height?: number; summary: string; stacked?: boolean; colorBy?: (d: D) => string; onPick?: (d: D) => void }) {
  return (
    <ChartFrame summary={summary} height={height} head={['', ...ys.map((y) => y.label)]} rows={cells(data, x, ys, f)}>
      <ResponsiveContainer><BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey={x} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} width={52} tickFormatter={f} />
        <Tooltip contentStyle={box} cursor={{ fill: 'var(--muted)', opacity: 0.6 }} formatter={(v) => f(Number(v))} />
        {ys.length > 1 && <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: 'var(--ink-2)' }}>{v}</span>} />}
        {ys.map((y, i) => <Bar key={y.key} dataKey={y.key} name={y.label} fill={y.color ?? SERIES[i]} maxBarSize={24} stackId={stacked ? 'a' : undefined} stroke={stacked ? 'var(--surface)' : undefined} strokeWidth={stacked ? 1 : 0} radius={stacked && i < ys.length - 1 ? 0 : [4, 4, 0, 0]} isAnimationActive={false} onClick={onPick && ((e) => onPick(e.payload as D))} className={onPick && 'cursor-pointer'}>{colorBy && data.map((d, j) => <Cell key={j} fill={colorBy(d)} />)}</Bar>)}
      </BarChart></ResponsiveContainer>
    </ChartFrame>
  );
}
/** Ranked magnitudes. Plain HTML so labels never clip and rows stay keyboard reachable. */
export function RankBars({ data, f = String, summary, onPick, color = 'var(--s1)' }: { data: { id: string; name: string; value: number; note?: ReactNode; color?: string }[]; f?: F; summary: string; onPick?: (id: string) => void; color?: string }) {
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1e-9);
  return (
    <ul aria-label={summary} className="space-y-2.5">
      {data.map((d) => {
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-[13px]"><span className="min-w-0 truncate font-medium">{d.name}</span><span className="shrink-0 tabular-nums">{f(d.value)}{d.note && <span className="ml-1.5 text-ink-2">{d.note}</span>}</span></span>
            <span aria-hidden className="mt-1 block h-2 rounded-r bg-muted"><span className="block h-2 rounded-r transition-[width] duration-300" style={{ width: `${(Math.abs(d.value) / max) * 100}%`, background: d.color ?? color }} /></span>
          </>
        );
        return <li key={d.id}>{onPick ? <button type="button" onClick={() => onPick(d.id)} className="block w-full rounded-md text-left hover:opacity-80">{body}</button> : body}</li>;
      })}
    </ul>
  );
}
export function Tornado({ bars, base, f }: { bars: { key: string; label: string; low: number; high: number; lowText?: string; highText?: string }[]; base: number; f: F }) {
  const lo = Math.min(base, ...bars.flatMap((b) => [b.low, b.high]));
  const hi = Math.max(base, ...bars.flatMap((b) => [b.low, b.high]));
  const p = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
  return (
    <figure>
      <figcaption className="mb-3 flex flex-wrap gap-x-4 text-xs text-ink-2"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[var(--s3)]" />Input at its low value</span><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[var(--s1)]" />Input at its high value</span><span>Line: current result, {f(base)}</span></figcaption>
      <ul className="space-y-3">
        {bars.map((b) => (
          <li key={b.key}>
            <p className="flex justify-between gap-3 text-[13px]"><span className="font-medium">{b.label}</span><span className="tabular-nums text-ink-2">{f(Math.min(b.low, b.high))} to {f(Math.max(b.low, b.high))}</span></p>
            <div aria-hidden className="relative mt-1 h-3 rounded bg-muted">
              {[[b.low, 'var(--s3)'], [b.high, 'var(--s1)']].map(([v, c], i) => <span key={i} className="absolute top-0 h-3" style={{ left: `${Math.min(p(v as number), p(base))}%`, width: `${Math.abs(p(v as number) - p(base))}%`, background: c as string, borderRadius: (v as number) < base ? '4px 0 0 4px' : '0 4px 4px 0' }} />)}
              <span className="absolute -top-0.5 h-4 w-0.5 bg-ink" style={{ left: `${p(base)}%` }} />
            </div>
            {b.lowText && <p className="mt-0.5 text-xs text-ink-2">{b.lowText} to {b.highText}</p>}
          </li>
        ))}
      </ul>
    </figure>
  );
}
export function Quadrant({ points, x, y, quads, summary, height = 320, fx = String, fy = String, size }: { points: { id: string; name: string; x: number; y: number; z?: number }[]; x: string; y: string; quads?: [string, string, string, string]; summary: string; height?: number; fx?: F; fy?: F; size?: string }) {
  const mx = Math.max(...points.map((p) => p.x), 1);
  const my = Math.max(...points.map((p) => p.y), 1);
  const X = mx * 1.15, Y = my * 1.15;
  return (
    <ChartFrame summary={summary} height={height} head={['Item', x, y, ...(size ? [size] : [])]} rows={points.map((p) => [p.name, fx(p.x), fy(p.y), ...(size ? [String(p.z)] : [])])}>
      <div className="relative h-full">
        {quads && <div className="pointer-events-none absolute inset-0 bottom-10 left-14 grid grid-cols-2 grid-rows-2 p-2 text-xs text-ink-2">{quads.map((q, i) => <span key={q} className={cn(i % 2 && 'text-right', i > 1 && 'self-end')}>{q}</span>)}</div>}
        <ResponsiveContainer><ScatterChart margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
          <XAxis type="number" dataKey="x" domain={[0, X]} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} tickFormatter={fx} label={{ value: x, position: 'insideBottom', offset: -12, fontSize: 12, fill: 'var(--ink-2)' }} />
          <YAxis type="number" dataKey="y" domain={[0, Y]} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} width={56} tickFormatter={fy} label={{ value: y, angle: -90, position: 'insideLeft', offset: 10, fontSize: 12, fill: 'var(--ink-2)' }} />
          <ZAxis dataKey="z" range={size ? [80, 700] : [110, 110]} />
          <ReferenceLine x={X / 2} stroke="var(--line)" /><ReferenceLine y={Y / 2} stroke="var(--line)" />
          <Tooltip cursor={false} content={({ payload }) => { const p = payload?.[0]?.payload as (typeof points)[number] | undefined; return p ? <div style={box} className="px-2.5 py-1.5"><strong>{p.name}</strong><br />{x}: {fx(p.x)}<br />{y}: {fy(p.y)}{size && <><br />{size}: {p.z}</>}</div> : null; }} />
          <Scatter data={points} fill="var(--s1)" fillOpacity={0.85} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>{points.length <= 12 && <LabelList dataKey="name" position="top" style={{ fontSize: 11, fill: 'var(--ink)' }} formatter={(v) => (String(v).length > 24 ? `${String(v).slice(0, 22)}…` : v) as string} />}</Scatter>
        </ScatterChart></ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}
/** Sequential single-hue heatmap. */
export function Heatmap({ rows, cols, get, summary, onPick }: { rows: string[]; cols: string[]; get: (r: string, c: string) => number; summary: string; onPick?: (r: string, c: string) => void }) {
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((c) => get(r, c))));
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={summary}>
      <table className="w-full border-separate border-spacing-0.5 text-xs"><caption className="sr-only">{summary}</caption>
        <thead><tr><th scope="col"><span className="sr-only">Theme</span></th>{cols.map((c) => <th key={c} scope="col" className="px-1 pb-1 text-center font-medium text-ink-2">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r}><th scope="row" className="max-w-40 truncate pr-2 text-left font-medium">{r}</th>{cols.map((c) => { const v = get(r, c); const a = v / max; return <td key={c} className="p-0"><button type="button" disabled={!onPick || !v} onClick={() => onPick?.(r, c)} aria-label={`${r}, ${c}: ${v}`} className="h-8 w-full min-w-10 rounded tabular-nums" style={{ background: v ? `color-mix(in srgb, #4f46e5 ${Math.round(8 + a * 80)}%, var(--surface))` : 'var(--muted)', color: a > 0.45 ? '#fff' : 'var(--ink)' }}>{v || ''}</button></td>; })}</tr>)}</tbody></table>
    </div>
  );
}
export const Sparkline = ({ values, label }: { values: number[]; label: string }) => {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 96 + 2},${22 - ((v - lo) / (hi - lo || 1)) * 18}`);
  return <svg viewBox="0 0 100 26" role="img" aria-label={label} className="h-6 w-24"><polyline points={pts.join(' ')} fill="none" stroke="var(--s1)" strokeWidth="1.8" strokeLinejoin="round" /><circle cx={pts.at(-1)!.split(',')[0]} cy={pts.at(-1)!.split(',')[1]} r="2.6" fill="var(--s1)" /></svg>;
};
