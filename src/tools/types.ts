import type { Block } from '@/lib/report';
export type V = Record<string, string | number>;
export interface FieldDef { k: string; l: string; t: 'text' | 'long' | 'num' | 'pct' | 'money' | 'select'; hint?: string; ph?: string; o?: string[]; min?: number; max?: number; optional?: boolean }
export interface TableDef { k: string; l: string; cols: { k: string; l: string; t: 'text' | 'num' | 'pct' | 'select'; o?: string[] }[]; max: number; add: string }
export type R = Record<string, string | number>[];
export interface Result { headline: string; tone?: 'ok' | 'warn' | 'bad' | 'neutral'; stats?: { l: string; v: string; s?: string }[]; chart?: { name: string; value: number }[]; chartFormat?: 'money' | 'num' | 'pct'; blocks: Block[]; warnings?: string[] }
export interface ToolDef {
  slug: string; name: string; group: 'Ideas and research' | 'Prioritization' | 'Requirements' | 'Strategy' | 'Finance' | 'Experiments and launch'; blurb: string; ai: boolean; intro: string;
  fields: FieldDef[]; table?: TableDef; example: V; exampleRows?: R; run: (v: V, rows: R) => Result | null; learn: { h: string; p: string }[]; related: string[];
}
