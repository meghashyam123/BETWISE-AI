import type { BusinessCase } from '@/db/types';
import { monthlyRate, npv, paybackMonths, unitEconomics } from '@/engine/finance';
type Units = BusinessCase['units'];
/** 36-month model: customers grow by a net rate, contribution pays for fixed cost and acquisition. */
export function caseModel(u: Units, months = 36, discount = 0.1) {
  const flows = [-u.investment];
  const rows: { m: number; customers: number; revenue: number; costs: number; cum: number }[] = [];
  let c = u.customers, cum = -u.investment;
  for (let m = 1; m <= months; m++) {
    const added = c * u.growth;
    const lost = c * u.churn;
    c = Math.max(0, c + added - lost);
    const revenue = c * u.arpu;
    const costs = revenue * (1 - u.margin) + added * u.cac + u.fixed;
    flows.push(revenue - costs); cum += revenue - costs;
    rows.push({ m, customers: c, revenue, costs, cum });
  }
  const eco = unitEconomics({ customers: u.customers, arpu: u.arpu, grossMargin: u.margin, monthlyChurn: u.churn, expansion: 0, cac: u.cac, newCustomers: u.customers * u.growth });
  const perCustomer = u.arpu * u.margin;
  return { rows, npv: npv(monthlyRate(discount), flows), payback: paybackMonths(flows), profit: cum, breakEvenCustomers: perCustomer > 0 ? Math.ceil(u.fixed / perCustomer) : null, eco, roi: u.investment > 0 ? cum / u.investment : null };
}
export const SCEN = [{ id: 'worst', name: 'Cautious', g: 0.6, ch: 1.3, inv: 1.25 }, { id: 'base', name: 'Expected', g: 1, ch: 1, inv: 1 }, { id: 'best', name: 'Optimistic', g: 1.3, ch: 0.8, inv: 1 }] as const;
export const scenario = (u: Units, s: (typeof SCEN)[number]): Units => ({ ...u, growth: u.growth * s.g, churn: Math.min(1, u.churn * s.ch), investment: u.investment * s.inv });
export const CASE_FIELDS: [string, string, string][] = [['summary', 'Executive summary', 'What you are asking for and why, in three sentences.'], ['problem', 'Problem', 'Who has it, how often, and what it costs them.'], ['solution', 'Proposed solution', ''], ['alternatives', 'Alternatives considered', 'Include doing nothing.'], ['customers', 'Target customers', ''], ['strategy', 'Strategic fit', ''], ['revenue', 'Revenue model', 'How does this make or save money?'], ['competition', 'Competitive landscape', ''], ['resources', 'Resources needed', 'People, time, tools.'], ['timeline', 'Timeline', ''], ['risks', 'Risks and mitigations', ''], ['metrics', 'Success metrics', ''], ['recommendation', 'Recommendation', '']];
