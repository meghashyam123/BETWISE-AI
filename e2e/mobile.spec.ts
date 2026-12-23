import { expect, test } from '@playwright/test';
import { sample } from './helpers';
const PAGES = ['/', '/tools', '/tools/rice-calculator', '/playground', '/free-access', '/app', '/app/feedback', '/app/lab', '/app/prioritization', '/app/roadmap', '/app/competitors', '/app/simulator', '/app/prd', '/app/experiments', '/app/impact', '/app/metrics', '/app/settings?tab=data', '/app/ask'];
test('no page is wider than a phone', async ({ page }) => {
  await sample(page); const wide: string[] = [];
  for (const p of PAGES) { await page.goto(p); await page.getByRole('heading', { level: 1 }).first().waitFor(); await page.waitForTimeout(500); const w = await page.evaluate(() => document.documentElement.scrollWidth); if (w > 413) wide.push(`${p} ${w}`); }
  expect(wide).toEqual([]);
});
test('menus work by touch', async ({ page }) => {
  await sample(page); await page.getByRole('button', { name: 'Open navigation' }).tap();
  await page.getByRole('link', { name: 'Product Roadmap' }).tap(); await page.waitForURL(/roadmap/);
  await page.goto('/'); await page.getByRole('button', { name: /menu|navigation/i }).tap();
  await page.getByRole('link', { name: 'Free Tools' }).first().tap(); await page.waitForURL(/tools/);
});
test('help text opens by touch', async ({ page }) => {
  await sample(page); await page.goto('/app/feedback');
  await page.getByRole('button', { name: 'More information' }).first().tap();
  await expect(page.getByRole('tooltip')).toBeVisible();
});
