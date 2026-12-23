import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { sample } from './helpers';

const SITE = ['/', '/product', '/features', '/how-it-works', '/playground', '/use-cases', '/tools', '/tools/rice-calculator', '/tools/competitor-comparison-tool', '/templates', '/free-access', '/integrations', '/blog/too-close-to-call', '/help', '/security', '/privacy', '/sign-in'];
const APP = ['', '/ask', '/decisions', '/projects', '/feedback', '/opportunities', '/competitors', '/personas', '/lab/new', '/boardroom', '/simulator', '/prioritization', '/business-case', '/prd', '/roadmap', '/experiments', '/launch', '/impact', '/metrics', '/journal', '/team', '/templates', '/integrations', '/notifications', '/settings', '/settings?tab=ai', '/settings?tab=data', '/usage', '/quality', '/founder'];
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

for (const theme of ['light', 'dark'] as const) {
  const scan = async (page: import('@playwright/test').Page, paths: string[]) => {
    const found: string[] = [];
    for (const p of paths) {
      await page.goto(p);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      await page.waitForTimeout(400);
      const r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      r.violations.forEach((v) => found.push(`${p} ${v.id} x${v.nodes.length}: ${v.nodes[0]!.target.join(' ')} ${v.nodes[0]!.failureSummary?.split('\n')[1]?.trim()}`));
    }
    expect(found).toEqual([]);
  };
  const dark = (page: import('@playwright/test').Page) => page.addInitScript((t) => { localStorage.setItem('betwise.theme', t); localStorage.setItem('betwise.prefs', JSON.stringify({ theme: t })); }, theme);
  chunk(SITE, 9).forEach((l, i) => test(`public pages ${i + 1} have no WCAG A or AA violations (${theme})`, async ({ page }) => { await dark(page); await scan(page, l); }));
  chunk(APP, 10).forEach((l, i) => test(`workspace pages ${i + 1} have no WCAG A or AA violations (${theme})`, async ({ page }) => { await dark(page); await sample(page); await scan(page, l.map((x) => `/app${x}`)); }));
}
