export interface Template { id: string; kind: 'decision' | 'prd' | 'experiment' | 'launch'; title: string; body: string; text: string }
export const TEMPLATES: Template[] = [
  { id: 'build-buy', kind: 'decision', title: 'Build, buy or partner', body: 'Compare owning a capability with paying for it.', text: 'We have 3 engineers and 10 weeks. Should we build our own billing system, buy a billing platform or partner with a payments provider?' },
  { id: 'retention-growth', kind: 'decision', title: 'Retention or acquisition', body: 'Where the next quarter of effort should go.', text: 'We have 5 engineers and 12 weeks. Should we improve onboarding, launch a referral program or expand to a new segment?' },
  { id: 'pricing', kind: 'decision', title: 'Change pricing', body: 'Weigh a price or packaging change against staying put.', text: 'We have 2 engineers and 5 weeks. Should we raise prices for new customers, introduce usage-based pricing or add an annual plan?' },
  { id: 'ai', kind: 'decision', title: 'Add an AI feature', body: 'Test an AI idea against less exciting work.', text: 'We have 4 engineers and 8 weeks and a budget of $60,000. Should we build an AI assistant, improve search or fix reporting speed?' },
  { id: 'debt', kind: 'decision', title: 'Technical debt or features', body: 'Make the cost of waiting visible.', text: 'We have 6 engineers and 8 weeks. Should we rewrite the reporting service, improve reliability or ship the requested dashboard features?' },
  { id: 'sunset', kind: 'decision', title: 'Retire a feature', body: 'Decide what to stop supporting.', text: 'We have 2 engineers and 4 weeks. Should we retire the legacy export, rebuild it or reduce its scope?' },
  { id: 'prd-feature', kind: 'prd', title: 'New feature PRD', body: 'Problem, goals, stories, requirements and rollout.', text: 'Let customers [do what] so that [outcome].' },
  { id: 'prd-improve', kind: 'prd', title: 'Improve an existing flow', body: 'For fixing something that already exists.', text: 'Reduce the steps needed to [complete task] in [area].' },
  { id: 'exp-onboarding', kind: 'experiment', title: 'Onboarding A/B test', body: 'Activation as the main metric, support contacts as a guardrail.', text: 'If we replace the setup form with a guided first task, then more new accounts activate, because they see value sooner.' },
  { id: 'exp-price', kind: 'experiment', title: 'Pricing test', body: 'Randomized by account, with revenue per visitor.', text: 'If we show annual pricing first, then revenue per new account rises, because more people choose annual.' },
  { id: 'launch-beta', kind: 'launch', title: 'Beta to launch plan', body: 'A 13-item checklist across four phases.', text: '' },
];
