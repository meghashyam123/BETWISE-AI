import type { Constraints, OptionInput, Risk, ScoreSource } from '@/engine/decision';
import type { Initiative } from '@/engine/prioritization';
import type { MonteCarloResult, SimInputs, Uncertainties } from '@/engine/simulation';
import type { Intent, Sentiment, Stage } from '@/engine/text';

export interface Row {
  id: string;
  wsId: string;
  createdAt: number;
  updatedAt: number;
}
export interface Profile {
  name?: string;
  role?: string;
  industry?: string;
  productType?: string;
  companySize?: string;
  objective?: string;
  challenge?: string;
}
export interface Workspace {
  id: string;
  name: string;
  kind: 'personal' | 'demo';
  scenario?: string;
  currency: string;
  timezone: string;
  profile: Profile;
  /** When true, nothing from this workspace may be sent to cloud AI. */
  localOnly: boolean;
  createdAt: number;
  updatedAt: number;
}
export interface Project extends Row { name: string; description: string; status: 'active' | 'archived' }

export interface DecisionOption extends OptionInput {
  description: string;
  /** Provenance per criterion. "accepted" means a person confirmed or edited it. */
  provenance: Record<string, { source: ScoreSource; accepted: boolean }>;
}
export interface Assumption {
  id: string;
  text: string;
  source: 'user' | 'template' | 'ai' | 'calculated';
  status: 'proposed' | 'accepted' | 'rejected';
}
export interface ExpectedOutcome { metric: string; baseline: number | null; target: number | null; higherIsBetter: boolean }
export type DecisionStatus = 'draft' | 'review' | 'approved' | 'rejected' | 'measured';
export interface DecisionSynthesis {
  text: import('@shared/ai').DecisionOutput;
  mode: 'cloud' | 'local';
  model: string;
  at: number;
  inputHash: string;
}
export interface Decision extends Row {
  title: string;
  problem: string;
  context: string;
  product: string;
  customers: string;
  objective: string;
  constraintsText: string;
  metricsText: string;
  priorities: string;
  projectId?: string;
  options: DecisionOption[];
  weights: Record<string, number>;
  constraints: Constraints;
  risk: Risk;
  worst: number;
  best: number;
  assumptions: Assumption[];
  status: DecisionStatus;
  version: number;
  chosenOptionId?: string;
  rationale: string;
  decidedAt?: number;
  expected: ExpectedOutcome[];
  synthesis?: DecisionSynthesis;
  analyzedAt?: number;
}
export interface DecisionVersion extends Row { decisionId: string; version: number; label: string; snapshot: Decision }
export type EvidenceKind = 'quote' | 'metric' | 'document' | 'research' | 'note';
export interface Evidence extends Row {
  decisionId?: string;
  opportunityId?: string;
  optionId?: string;
  text: string;
  kind: EvidenceKind;
  stance: 'supports' | 'contradicts' | 'context';
  strength: 1 | 2 | 3;
  source: string;
  sourceId?: string;
  url?: string;
}
export interface Doc extends Row { name: string; type: string; size: number; text: string }
export interface Chunk extends Row { documentId: string; n: number; text: string }
export interface FeedbackItem extends Row {
  text: string;
  source: string;
  segment: string;
  date: number;
  score: number;
  sentiment: Sentiment;
  intent: Intent;
  urgency: number;
  stage: Stage;
  themeId?: string;
  importId?: string;
  corrected?: boolean;
  flagged?: boolean;
}
export interface Theme extends Row { label: string; keywords: string[]; renamed?: boolean }
export interface Persona extends Row {
  name: string; segment: string; role: string; goals: string; pains: string; behaviours: string; quote: string; quoteSourceId?: string; origin: 'user' | 'evidence' | 'ai';
}
export type OppStatus = 'new' | 'validating' | 'validated' | 'planned' | 'dropped';
export interface Opportunity extends Row {
  title: string; problem: string; segment: string; outcome: string; themeId?: string; feedbackIds: string[];
  frequency: number; severity: number; reach: number | null; value: string; revenueAffected: number | null;
  alternatives: string; solutions: { id: string; text: string; experiment?: string }[]; validation: string; owner: string; status: OppStatus;
}
export interface Assessment extends Row {
  decisionId: string;
  mode: 'rules' | 'cloud' | 'local';
  style: 'quick' | 'advanced';
  model?: string;
  panels: import('@shared/ai').Panel[];
  summary: import('@shared/ai').BoardSummary;
  followups: { q: string; a: string; mode: 'rules' | 'cloud' | 'local' }[];
}
export interface Simulation extends Row { name: string; template: string; inputs: SimInputs; uncertain: Uncertainties; runs: number; result?: MonteCarloResult; decisionId?: string }
export interface Competitor extends Row {
  name: string; website: string; positioning: string; price: number | null; priceNote: string; strengths: string; weaknesses: string; x: number; y: number; features: Record<string, 'yes' | 'partial' | 'no' | 'unknown'>;
}
export interface Insight extends Row { competitorId: string; claim: string; kind: 'observed' | 'interpretation'; url: string; retrievedAt: number }
export interface PriorityModel extends Row { name: string; items: Initiative[]; criteria: { key: string; label: string; weight: number }[]; capacity: number; manualOrder: string[]; overrides: { itemId: string; note: string; at: number }[] }
export type RoadType = 'initiative' | 'epic' | 'story' | 'task' | 'milestone';
export interface RoadItem extends Row {
  title: string; type: RoadType; parentId?: string; lane: 'now' | 'next' | 'later'; status: 'todo' | 'doing' | 'review' | 'done'; start: number; end: number; owner: string; effort: number; progress: number;
  objective: string; keyResult: string; dependsOn: string[]; risk: 'low' | 'medium' | 'high'; priority: number; decisionId?: string; prdId?: string; release?: string; order: number;
}
export interface Prd extends Row { title: string; html: string; decisionId?: string; opportunityId?: string; trace: { claim: string; ref: string; href: string }[]; version: number; origin: 'template' | 'ai' | 'user' }
export interface PrdVersion extends Row { prdId: string; version: number; html: string; label: string }
export interface Arm { name: string; users: number; conversions: number }
export interface Experiment extends Row {
  title: string; type: string; hypothesis: string; audience: string; primaryMetric: string; secondaryMetrics: string; guardrails: string; baseline: number; mde: number; alpha: number; power: number; dailyUsers: number;
  minPractical: number; stopConditions: string; successCriteria: string; status: 'draft' | 'running' | 'completed' | 'stopped'; startedAt?: number; endedAt?: number; arms: Arm[]; peeks: number; findings: string; decisionId?: string; opportunityId?: string; notes: string;
}
export interface Metric extends Row { name: string; unit: 'pct' | 'money' | 'num'; definition: string; higherIsBetter: boolean }
export interface Observation extends Row { metricId: string; date: number; value: number; segment: string }
export interface OutcomeMetric extends ExpectedOutcome { actual: number | null }
export interface Outcome extends Row {
  decisionId: string; metrics: OutcomeMetric[]; estCost: number; actualCost: number | null; estWeeks: number; actualWeeks: number | null; estValue: number; actualValue: number | null;
  customerFeedback: string; otherChanges: string; lessons: string; measuredAt?: number;
}
export interface BusinessCase extends Row { title: string; decisionId?: string; fields: Record<string, string>; tam: number; samPct: number; somPct: number; sizingSource: string; sizingUrl: string; units: { customers: number; arpu: number; margin: number; churn: number; cac: number; growth: number; fixed: number; investment: number } }
export interface Launch extends Row { title: string; date: number; decisionId?: string; fields: Record<string, string>; checklist: { id: string; text: string; phase: string; done: boolean; owner: string }[] }
export interface Conversation extends Row { title: string }
export interface Citation { n: number; label: string; text: string; href: string }
export interface ChatMessage extends Row { conversationId: string; role: 'user' | 'assistant'; text: string; mode?: 'rules' | 'cloud' | 'local'; citations?: Citation[]; table?: { head: string[]; rows: string[][] }; chart?: { name: string; value: number }[]; action?: { kind: string; label: string; payload: Record<string, unknown>; done?: boolean }; rating?: 1 | -1 }
export interface Comment extends Row { entityId: string; author: string; text: string; resolved?: boolean }
export interface Approval extends Row { decisionId: string; reviewer: string; vote: 'approve' | 'reject' | 'abstain'; note: string }
export interface Notification extends Row { title: string; body: string; href: string; read: 0 | 1 }
export interface Usage extends Row { kind: 'event' | 'ai'; name: string; day: string; mode?: string; ms?: number; ok?: boolean; error?: string; tokens?: number; promptVersion?: string }
export interface Evaluation extends Row { suite: string; mode: string; model: string; cases: { id: string; name: string; metric: string; pass: boolean; detail: string; ms: number }[] }
export interface Audit extends Row { action: string; entity: string; entityId: string; detail: string }
export interface Integration extends Row { provider: string; config: Record<string, string>; lastTest?: number; lastResult?: string }
export interface SharedReport extends Row { decisionId: string; url: string; token: string; expiresAt: number; revoked?: boolean }
export interface AiCache { key: string; at: number; value: unknown }
