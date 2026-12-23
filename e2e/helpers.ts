import type { Page } from '@playwright/test';
export async function sample(page: Page, id = 'orbitflow') { await page.goto(`/app/start?demo=${id}`); await page.waitForURL(/\/app(?!\/start)/); await page.getByRole('heading', { level: 1 }).first().waitFor(); }
export async function workspace(page: Page, name = 'Test') { await page.goto('/app/start?new=1'); await page.getByLabel(/workspace name/i).fill(name); await page.getByRole('button', { name: 'Create and add a decision' }).click(); await page.waitForURL(/lab\/new/); }
export const go = (page: Page, name: string) => page.getByRole('navigation', { name: 'Application' }).getByRole('link', { name, exact: true }).click();
