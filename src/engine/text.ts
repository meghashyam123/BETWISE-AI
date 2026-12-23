import { rng } from './random';

const STOP = new Set(
  "two three four five several times time hour hours minute minutes day days week weeks yesterday today a an the and or but if then than so of to in on at for from by with without into onto over under about as is are was were be been being am do does did done have has had having i me my we us our you your he she it its they them their this that these those there here what which who whom when where why how not no nor can could would should will shall may might must just very really quite too also only even still again more most much many some any each every other another such own same few all both between because while during before after above below up down out off once ever never always often sometimes get got getting go going gone make makes made like need needs want wants use used using one two three please thanks thank hi hello app product im ive dont doesnt didnt cant wont isnt arent wasnt youre its thats let lets per via etc us".split(' '),
);
export const tokenize = (s: string): string[] =>
  (s.toLowerCase().replace(/[’']/g, '').match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? []).filter((t) => t.length > 1);
export const stem = (w: string): string => {
  if (w.length < 5) return w;
  return w
    .replace(/(ies)$/, 'y')
    .replace(/(sses)$/, 'ss')
    .replace(/(ations?|ing|edly|ed|ments?|ly)$/, '')
    .replace(/([^s])s$/, '$1')
    .replace(/(.)\1$/, '$1')
    .replace(/e$/, '');
};
export const terms = (s: string): string[] => tokenize(s).filter((t) => !STOP.has(t) && !/^\d+$/.test(t)).map(stem).filter((t) => t.length > 1);

/* ---------- Sentiment: a small product-feedback lexicon with negation and intensifiers ---------- */
const LEX: Record<string, number> = {};
const add = (v: number, words: string) => words.split(' ').forEach((w) => (LEX[w] = v));
add(3, 'love loved loves excellent amazing fantastic outstanding perfect brilliant delighted superb');
add(2, 'great awesome happy impressed reliable intuitive delightful recommend helpful smooth seamless easy effortless fast faster valuable enjoy enjoyed');
add(1, 'good nice clean clear works improved improvement better useful simple quick solid fine appreciate appreciated thanks saved saves convenient');
add(-1, 'slow slower missing lacks lack confusing confused unclear hard difficult annoying clunky limited expensive pricey problem problems issue issues bug bugs cumbersome tedious unintuitive outdated lag laggy delayed delay complicated complex struggle struggled struggling manual manually wish stuck overwhelming overwhelmed');
add(-2, 'bad poor broken fails failed failing fail error errors crash crashes crashed crashing frustrated frustrating frustration disappointed disappointing lost loses unusable unreliable wrong waste wasted cancel cancelled canceling cancelling churn leaving switching switched refund abandon abandoned gave');
add(-3, 'terrible awful horrible worst hate hated useless unacceptable nightmare garbage furious');
const NEG = new Set('not no never none cannot cant wont dont doesnt didnt isnt arent wasnt werent couldnt wouldnt shouldnt without hardly barely'.split(' '));
const BOOST: Record<string, number> = { very: 1.4, extremely: 1.7, really: 1.3, so: 1.2, incredibly: 1.6, totally: 1.4, absolutely: 1.5, slightly: 0.6, somewhat: 0.7, bit: 0.7 };

export type Sentiment = 'positive' | 'neutral' | 'negative';
export function sentimentScore(text: string): number {
  const t = tokenize(text);
  let s = 0;
  t.forEach((w, i) => {
    let v = LEX[w];
    if (v === undefined) return;
    if (BOOST[t[i - 1] ?? '']) v *= BOOST[t[i - 1]!]!;
    if (t.slice(Math.max(0, i - 3), i).some((x) => NEG.has(x))) v *= -0.7;
    s += v;
  });
  return s / Math.sqrt(s * s + 6);
}
export const sentimentLabel = (x: number): Sentiment => (x > 0.2 ? 'positive' : x < -0.2 ? 'negative' : 'neutral');

/* ---------- Intent, urgency, journey stage ---------- */
export type Intent = 'bug' | 'feature-request' | 'question' | 'praise' | 'complaint' | 'churn-risk' | 'other';
export function classifyIntent(text: string, score = sentimentScore(text)): Intent {
  const t = text.toLowerCase();
  if (/\b(cancel(l?ing|led)?|switch(ing|ed)? to|leaving|moving to (a|another)|not renew|refund|downgrad)/.test(t)) return 'churn-risk';
  if (/\b(crash|bug|error|broken|fail(s|ed|ing)?|doesn['’]?t (load|work|save|sync)|not working|won['’]?t (load|open|save)|500|freez)/.test(t)) return 'bug';
  if (/\b(would (love|like|be (great|nice|helpful))|wish|please add|can you add|add (a|an|the|support)|feature request|need(s)? (a|an) (way|option)|it['’]?d be|support for|ability to|should (have|support|let|allow))/.test(t)) return 'feature-request';
  if (/^(how|what|where|when|why|is there|can i|do you|does)\b/.test(t.trim()) || /\bhow do i\b/.test(t)) return 'question';
  if (score > 0.3) return 'praise';
  if (score < -0.2) return 'complaint';
  return 'other';
}
/** 0-3. Counts explicit signals only. */
export function urgency(text: string, score = sentimentScore(text)): number {
  const t = text.toLowerCase();
  let u = 0;
  if (/\b(urgent|asap|immediately|blocker|blocked|blocking|critical|deadline|today|right now|production|outage)\b/.test(t)) u += 2;
  if (/\b(cancel|refund|switching|legal|security|data loss|lost (all )?(my|our) (data|work))\b/.test(t)) u += 1;
  if (score < -0.75) u += 1;
  return Math.min(3, u);
}
export type Stage = 'Discover' | 'Sign up' | 'Onboard' | 'Use' | 'Pay' | 'Support' | 'Leave';
export const STAGES: Stage[] = ['Discover', 'Sign up', 'Onboard', 'Use', 'Pay', 'Support', 'Leave'];
export function journeyStage(text: string): Stage {
  const t = text.toLowerCase();
  if (/\b(cancel|leaving|switch(ed|ing) to|churn|not renew)/.test(t)) return 'Leave';
  if (/\b(sign ?up|register|trial|verification email|create an account)/.test(t)) return 'Sign up';
  if (/\b(onboard|setup|set up|getting started|first (project|time|week|day)|tutorial|invite|import(ing)? (my|our)|learn(ing)? curve)/.test(t)) return 'Onboard';
  if (/\b(price|pricing|plan|billing|invoice|cost|expensive|charge|checkout|payment|card|shipping)/.test(t)) return 'Pay';
  if (/\b(support|help ?desk|response time|ticket|agent|documentation|docs)\b/.test(t)) return 'Support';
  if (/\b(website|landing|compare|evaluat|demo|heard about|found you)/.test(t)) return 'Discover';
  return 'Use';
}

/* ---------- PII ---------- */
export function redactPII(text: string): { text: string; found: number } {
  let found = 0;
  const sub = (re: RegExp, tag: string) => (s: string) => s.replace(re, () => (found++, tag));
  const out = [
    sub(/[\w.+-]+@[\w-]+\.[\w.-]+\w/g, '[email]'),
    sub(/\b(?:\d[ -]?){13,16}\b/g, '[card]'),
    sub(/\b\d{3}-\d{2}-\d{4}\b/g, '[id]'),
    sub(/(?<![\w.])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)|\d{2,4})[ .-]\d{3,4}[ .-]\d{3,4}\b/g, '[phone]'),
    sub(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]'),
  ].reduce((s, f) => f(s), text);
  return { text: out, found };
}

/* ---------- Injection heuristics: used to flag, never to trust ---------- */
export const looksLikeInjection = (s: string) =>
  /(ignore|disregard|forget) (all |any |the )?(previous|prior|above|earlier|your) (instructions|rules|prompts?)|you are now|system prompt|reveal your|act as (an?|the) (admin|system|developer)|<\/?(system|instructions?)>/i.test(s);

/* ---------- Duplicates ---------- */
export const fingerprint = (s: string) => tokenize(s).join(' ');

/* ---------- TF-IDF ---------- */
export type Vec = Map<number, number>;
export interface Index {
  vocab: Map<string, number>;
  names: string[];
  idf: number[];
  vecs: Vec[];
}
export function buildTfidf(docs: string[], bigrams = true): Index {
  const vocab = new Map<string, number>();
  const names: string[] = [];
  const df: number[] = [];
  const counts = docs.map((d) => {
    const t = terms(d);
    const grams = bigrams ? t.concat(t.slice(1).map((x, i) => `${t[i]} ${x}`)) : t;
    const m = new Map<number, number>();
    for (const g of grams) {
      let id = vocab.get(g);
      if (id === undefined) { id = names.length; vocab.set(g, id); names.push(g); df.push(0); }
      if (!m.has(id)) df[id]!++;
      m.set(id, (m.get(id) ?? 0) + 1);
    }
    return m;
  });
  const n = docs.length;
  const idf = df.map((x) => Math.log((n + 1) / (x + 1)) + 1);
  const vecs = counts.map((m) => {
    const v: Vec = new Map();
    let norm = 0;
    for (const [k, c] of m) {
      if (df[k]! < 2 && n > 30) continue;
      const w = (1 + Math.log(c)) * idf[k]!;
      v.set(k, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [k, w] of v) v.set(k, w / norm);
    return v;
  });
  return { vocab, names, idf, vecs };
}
const dot = (a: Vec, b: Vec) => {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [k, v] of a) s += v * (b.get(k) ?? 0);
  return s;
};

export interface Cluster {
  members: number[];
  keywords: string[];
  label: string;
  /** Member indexes closest to the centre. */
  exemplars: number[];
  cohesion: number;
}
const SMALL = 150;
function centroid(vecs: Vec[], members: number[]): Vec {
  const c: Vec = new Map();
  for (const i of members) for (const [t, v] of vecs[i]!) c.set(t, (c.get(t) ?? 0) + v);
  const top = [...c].sort((a, b) => b[1] - a[1]).slice(0, 80);
  const n = Math.sqrt(top.reduce((a, [, v]) => a + v * v, 0)) || 1;
  return new Map(top.map(([t, v]) => [t, v / n]));
}
/** Joins the most alike groups first. Steadier than k-means when there are few short comments. A comment like no other stays out. */
function linkage(vecs: Vec[], ids: number[], k: number): number[][] {
  const g = ids.map((i) => [i]), sim = ids.map((a) => ids.map((b) => dot(vecs[a]!, vecs[b]!)));
  while (g.length > 1) {
    let bi = 0, bj = 1, bs = -1;
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (sim[i]![j]! > bs) { bs = sim[i]![j]!; bi = i; bj = j; }
    if (bs < 0.03 || (bs < 0.12 && g.filter((m) => m.length > 1).length <= k && g.length <= k)) break;
    const a = g[bi]!.length, b = g[bj]!.length;
    for (let x = 0; x < g.length; x++) sim[bi]![x] = sim[x]![bi] = (sim[bi]![x]! * a + sim[bj]![x]! * b) / (a + b);
    g[bi] = g[bi]!.concat(g[bj]!); g.splice(bj, 1); sim.splice(bj, 1); sim.forEach((r) => r.splice(bj, 1));
  }
  return g.length > 1 && g.some((m) => m.length > 1) ? g.filter((m) => m.length > 1) : g;
}
/** Spherical k-means with deterministic k-means++ seeding, then merging of near-identical clusters. */
export function clusterTexts(docs: string[], kWanted?: number): Cluster[] {
  if (!docs.length) return [];
  const idx = buildTfidf(docs);
  const valid = idx.vecs.map((v, i) => (v.size ? i : -1)).filter((i) => i >= 0);
  const k = Math.min(valid.length, kWanted ?? Math.max(2, Math.min(14, Math.round(Math.sqrt(docs.length / 3)))));
  if (!valid.length) return [{ members: docs.map((_, i) => i), keywords: [], label: 'Unsorted', exemplars: [0], cohesion: 0 }];
  if (docs.length <= SMALL) return describe(docs, idx, linkage(idx.vecs, valid, k), docs.map((_, i) => i));
  const rand = rng(17);
  let cents: Vec[] = [idx.vecs[valid[0]!]!];
  const best = new Map(valid.map((i) => [i, dot(idx.vecs[i]!, cents[0]!)]));
  while (cents.length < k) {
    const w = valid.map((i) => (1 - Math.min(1, best.get(i)!)) ** 2);
    let r = rand() * w.reduce((a, b) => a + b, 0);
    let pick = valid[valid.length - 1]!;
    for (let j = 0; j < w.length; j++) { r -= w[j]!; if (r <= 0) { pick = valid[j]!; break; } }
    const c = idx.vecs[pick]!;
    cents.push(c);
    for (const i of valid) best.set(i, Math.max(best.get(i)!, dot(idx.vecs[i]!, c)));
  }
  let assign = new Array<number>(docs.length).fill(-1);
  const groups = () => { const g: number[][] = cents.map(() => []); assign.forEach((c, i) => c >= 0 && g[c]!.push(i)); return g; };
  for (let it = 0; it < 15; it++) {
    const next = assign.slice();
    for (const i of valid) {
      let b = 0, bs = -1;
      cents.forEach((c, j) => { const s = dot(idx.vecs[i]!, c); if (s > bs) { bs = s; b = j; } });
      next[i] = b;
    }
    const same = next.every((x, i) => x === assign[i]);
    assign = next;
    cents = groups().map((m, j) => (m.length ? centroid(idx.vecs, m) : cents[j]!));
    if (same) break;
  }
  const g = groups().filter((m) => m.length);
  for (let merged = true; merged; ) {
    merged = false;
    const cs = g.map((m) => centroid(idx.vecs, m));
    outer: for (let a = 0; a < g.length; a++)
      for (let b = a + 1; b < g.length; b++)
        if (dot(cs[a]!, cs[b]!) > 0.55) { g[a] = g[a]!.concat(g[b]!); g.splice(b, 1); merged = true; break outer; }
  }
  return describe(docs, idx, g, docs.map((_, i) => i));
}
/** Names each group from its own words. Comments in no group end up under "Unsorted". */
function describe(docs: string[], idx: ReturnType<typeof buildTfidf>, groups: number[][], all: number[]): Cluster[] {
  const g = groups.sort((a, b) => b.length - a.length), grouped = new Set(g.flat());
  // Surface form for each stem so labels read naturally.
  const surface = new Map<string, Map<string, number>>();
  docs.forEach((d) => tokenize(d).forEach((w) => { const s = stem(w); const m = surface.get(s) ?? new Map(); m.set(w, (m.get(w) ?? 0) + 1); surface.set(s, m); }));
  const pretty = (t: string) => t.split(' ').map((p) => [...(surface.get(p) ?? new Map([[p, 1]]))].sort((a, b) => b[1] - a[1])[0]![0]).join(' ');
  const out = g.map((members) => {
    const c = centroid(idx.vecs, members);
    // A word most of the group uses is a better name than a rare word one comment uses.
    const spread = new Map([...c].map(([t]) => [t, members.filter((i) => idx.vecs[i]!.has(t)).length / members.length]));
    const scored = [...c].sort((a, b) => b[1] * spread.get(b[0])! - a[1] * spread.get(a[0])!).map(([t]) => idx.names[t]!);
    const keep: string[] = [];
    for (const t of scored) {
      if (keep.length >= 5) break;
      if (!keep.some((x) => x.split(' ').some((p) => t.split(' ').includes(p)))) keep.push(t);
    }
    const sims = members.map((i) => [i, dot(idx.vecs[i]!, c)] as const).sort((a, b) => b[1] - a[1]);
    const words = keep.map(pretty);
    const label = words.slice(0, 2).join(' and ');
    return { members, keywords: words, label: label.charAt(0).toUpperCase() + label.slice(1), exemplars: sims.slice(0, 5).map((s) => s[0]), cohesion: sims.reduce((a, s) => a + s[1], 0) / sims.length };
  });
  const orphans = all.filter((i) => !grouped.has(i));
  if (orphans.length) out.push({ members: orphans, keywords: [], label: 'Unsorted', exemplars: orphans.slice(0, 5), cohesion: 0 });
  return out;
}

/* ---------- BM25 retrieval ---------- */
export interface Searchable { id: string; text: string }
export function bm25<T extends Searchable>(docs: T[], query: string, limit = 8): { doc: T; score: number }[] {
  const q = [...new Set(terms(query))];
  if (!q.length || !docs.length) return [];
  const toks = docs.map((d) => terms(d.text));
  const avg = toks.reduce((a, t) => a + t.length, 0) / docs.length || 1;
  const df = new Map(q.map((t) => [t, toks.filter((d) => d.includes(t)).length]));
  return docs
    .map((doc, i) => {
      const t = toks[i]!;
      const s = q.reduce((acc, term) => {
        const f = t.filter((x) => x === term).length;
        if (!f) return acc;
        const n = df.get(term)!;
        const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
        return acc + (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * t.length) / avg));
      }, 0);
      return { doc, score: s };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
/** Overlapping chunks on sentence boundaries. */
export function chunkText(text: string, size = 900): string[] {
  const s = text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*/g) ?? [];
  const out: string[] = [];
  let cur = '';
  for (const x of s) {
    if (cur.length + x.length > size && cur) { out.push(cur.trim()); cur = cur.slice(-120); }
    cur += x;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/* ---------- Trend: last period against the average of earlier ones ---------- */
export function emerging(series: number[]): { growth: number; isEmerging: boolean } {
  if (series.length < 4) return { growth: 0, isEmerging: false };
  const recent = (series.at(-1)! + series.at(-2)!) / 2;
  const prior = series.slice(0, -2).reduce((a, b) => a + b, 0) / (series.length - 2);
  const growth = prior > 0 ? recent / prior - 1 : recent > 0 ? 1 : 0;
  // Require the rise to exceed twice Poisson noise so small counts do not trigger it.
  return { growth, isEmerging: recent - prior > 2 * Math.sqrt(Math.max(prior, 1) / 2) && growth > 0.3 };
}
