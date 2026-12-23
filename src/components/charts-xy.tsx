import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, LabelList } from 'recharts';
import { cn } from '@/lib/utils';
import { ChartFrame, SERIES, type D, type F } from './charts';

const tick = { fill: 'var(--ink-2)', fontSize: 12 };
const box = { background: 'var(--raised)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12, color: 'var(--ink)', boxShadow: 'var(--shadow-lg)' };
const cells = (data: D[], x: string, ys: { key: string }[], f: F) => data.map((d) => [String(d[x]), ...ys.map((y) => (d[y.key] === null || d[y.key] === undefined ? '–' : f(Number(d[y.key]))))]);

export function Lines({ data, x, ys, f = String, height, summary, zero, refY, area }: { data: D[]; x: string; ys: { key: string; label: string; color?: string; dash?: boolean }[]; f?: F; height?: number; summary: string; zero?: boolean; refY?: { v: number; label: string }; area?: boolean }) {
  const C = area ? AreaChart : LineChart;
  return (
    <ChartFrame summary={summary} height={height} head={['', ...ys.map((y) => y.label)]} rows={cells(data, x, ys, f)}>
      <ResponsiveContainer><C accessibilityLayer={false} data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
      <ResponsiveContainer><BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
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
/** Puts each label above its point, or below when that would cover a neighbour. A label with no room is left to the tooltip and table. */
function labelPlaces(points: { name: string; x: number; y: number }[], X: number, Y: number) {
  // Sized for a typical plot. Close enough to avoid overlaps without measuring text.
  const W = 420, H = 250, taken: [number, number, number, number][] = points.map((p) => { const x = (p.x / X) * W, y = H - (p.y / Y) * H; return [x - 5, y - 5, x + 5, y + 5]; });
  return points.map((p, i) => {
    const x = (p.x / X) * W, y = H - (p.y / Y) * H, w = Math.min(p.name.length, 27) * 6, end = p.x / X > 0.8, l = end ? x - w : x - w / 2;
    for (const v of ['top', 'bottom'] as const) {
      const t = v === 'top' ? y - 20 : y + 7, box: [number, number, number, number] = [l, t, l + w, t + 13];
      if (!taken.some((q, j) => j !== i && q[0] < box[2] && q[2] > box[0] && q[1] < box[3] && q[3] > box[1])) { taken.push(box); return { v, end }; }
    }
    return { v: null, end };
  });
}
function PointLabel({ x, y, width, height, value, n, at }: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: unknown; n: number; at: ReturnType<typeof labelPlaces> }) {
  const a = at[n];
  if (!a?.v) return null;
  const t = String(value), w = Number(width) || 0, h = Number(height) || 0;
  return <text x={Number(x) + (a.end ? w : w / 2)} y={a.v === 'top' ? Number(y) - 5 : Number(y) + h + 12} textAnchor={a.end ? 'end' : 'middle'} fontSize={11} fill="var(--ink)">{t.length > 28 ? `${t.slice(0, 26)}…` : t}</text>;
}
export function Quadrant({ points, x, y, quads, summary, height = 320, fx = String, fy = String, size }: { points: { id: string; name: string; x: number; y: number; z?: number }[]; x: string; y: string; quads?: [string, string, string, string]; summary: string; height?: number; fx?: F; fy?: F; size?: string }) {
  const mx = Math.max(...points.map((p) => p.x), 1);
  const my = Math.max(...points.map((p) => p.y), 1);
  const X = mx * 1.15, Y = my * 1.2;
  const places = labelPlaces(points, X, Y);
  return (
    <ChartFrame summary={summary} height={height} head={['Item', x, y, ...(size ? [size] : [])]} rows={points.map((p) => [p.name, fx(p.x), fy(p.y), ...(size ? [String(p.z)] : [])])}>
      <div className="relative h-full">
        {quads && <div className="pointer-events-none absolute inset-0 bottom-10 left-14 grid grid-cols-2 grid-rows-2 p-2 text-xs text-ink-2">{quads.map((q, i) => <span key={q} className={cn(i % 2 && 'text-right', i > 1 && 'self-end')}>{q}</span>)}</div>}
        <ResponsiveContainer><ScatterChart accessibilityLayer={false} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
          <XAxis type="number" dataKey="x" domain={[0, X]} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} tickFormatter={fx} label={{ value: x, position: 'insideBottom', offset: -12, fontSize: 12, fill: 'var(--ink-2)' }} />
          <YAxis type="number" dataKey="y" domain={[0, Y]} tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} width={56} tickFormatter={fy} label={{ value: y, angle: -90, position: 'insideLeft', offset: 10, fontSize: 12, fill: 'var(--ink-2)' }} />
          <ZAxis dataKey="z" range={size ? [80, 700] : [110, 110]} />
          <ReferenceLine x={X / 2} stroke="var(--line)" /><ReferenceLine y={Y / 2} stroke="var(--line)" />
          <Tooltip cursor={false} content={({ payload }) => { const p = payload?.[0]?.payload as (typeof points)[number] | undefined; return p ? <div style={box} className="px-2.5 py-1.5"><strong>{p.name}</strong><br />{x}: {fx(p.x)}<br />{y}: {fy(p.y)}{size && <><br />{size}: {p.z}</>}</div> : null; }} />
          <Scatter data={points} fill="var(--s1)" fillOpacity={0.85} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>{points.length <= 14 && <LabelList dataKey="name" content={(q) => <PointLabel {...q} n={Number(q.index)} at={places} />} />}</Scatter>
        </ScatterChart></ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}
