import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

/** The full path a product manager takes, in one browser, without an account or any AI. */
test('from a question on the home page to a measured outcome', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const nav = (n: string) => page.getByRole('navigation', { name: 'Application' }).getByRole('link', { name: n, exact: true }).click();
  let decision = '';

  await test.step('1 to 3: open the home page, enter a decision, see a first analysis', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Stop guessing');
    await page.getByLabel('Describe a product decision').first().fill('We have 4 engineers and 8 weeks. Should we improve onboarding, introduce a referral program or build an AI assistant?');
    await page.getByRole('button', { name: 'Compare options' }).first().click();
    await expect(page.getByRole('region', { name: 'Your comparison' })).toContainText('Improve onboarding');
  });
  await test.step('4 and 5: create a workspace and keep the decision', async () => {
    await page.getByRole('region', { name: 'Your comparison' }).getByRole('button').last().click();
    await page.waitForURL(/app\/start/);
    await page.getByLabel(/workspace name/i).fill('Journey');
    await page.getByRole('button', { name: 'Create and add a decision' }).click();
    await page.waitForURL(/app\/lab\/new/);
    await expect(page.getByLabel('Describe the decision')).toHaveValue(/referral program/);
    await page.getByRole('button', { name: 'Compare alternatives' }).click();
    await page.waitForURL(/app\/lab\/(?!new)/);
    decision = page.url();
    await expect(page.getByText('Not enough evidence').first()).toBeVisible();
  });
  await test.step('6 and 7: upload feedback and read the themes', async () => {
    await nav('Customer Discovery');
    await page.getByRole('button', { name: 'Add feedback' }).first().click();
    await page.locator('input[type=file]').setInputFiles('e2e/fixtures/feedback.csv');
    await page.getByRole('button', { name: /^Add 12/ }).click();
    await expect(page.getByText('Themes by volume')).toBeVisible();
    await expect(page.getByText(/import/i).first()).toBeVisible();
  });
  await test.step('8: turn a theme into an opportunity', async () => {
    await page.getByRole('list', { name: 'Themes by number of comments' }).getByRole('button').first().click();
    await page.getByRole('button', { name: 'Create opportunity' }).click();
    await nav('Opportunity Hub');
    await expect(page.getByText(/Strong evidence|comments/).first()).toBeVisible();
  });
  await test.step('9: compare alternatives with evidence', async () => {
    await page.goto(`${decision}?tab=evidence`);
    await page.getByRole('button', { name: 'From customer feedback' }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Search feedback').fill('import');
    await d.getByRole('button', { name: 'Add' }).first().click();
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Compare' }).click();
    await expect(page.getByRole('heading', { name: 'Ranking', exact: true })).toBeVisible();
  });
  await test.step('10: hold a Boardroom review', async () => {
    await page.goto(decision.replace('/lab/', '/boardroom/'));
    await page.getByRole('button', { name: 'Start review' }).first().click();
    await expect(page.getByText('Where they stand')).toBeVisible({ timeout: 20_000 });
  });
  await test.step('11: change a simulation', async () => {
    await nav('Strategy Simulator');
    await page.getByRole('button', { name: /Customer retention/ }).click();
    await page.waitForURL(/simulator\/.+/);
    const npv = page.getByText('Net present value').first().locator('..');
    const before = await npv.innerText();
    await page.getByRole('slider').first().focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
    await expect(npv).not.toHaveText(before);
  });
  await test.step('12: approve', async () => {
    await page.goto(`${decision}?tab=decide`);
    await page.getByRole('button', { name: /^Add metric/ }).click();
    await page.getByLabel('Metric').first().fill('Activation rate');
    await page.getByLabel('Baseline').first().fill('40');
    await page.getByLabel('Target').first().fill('50');
    await page.getByLabel('Reason').fill('Setup problems come up most often in feedback.');
    await page.getByLabel('Chosen alternative').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Approve decision' }).click();
    await expect(page.getByRole('heading', { name: 'Carry it out' })).toBeVisible();
  });
  await test.step('13: generate a PRD', async () => {
    await page.getByRole('button', { name: 'Generate PRD' }).click();
    await page.waitForURL(/prd\/.+/);
    await expect(page.locator('.ProseMirror')).toContainText('Improve onboarding');
  });
  await test.step('14 and 15: add a roadmap item and an experiment', async () => {
    await page.goto(`${decision}?tab=decide`);
    await page.getByRole('button', { name: 'Create initiative' }).click();
    await page.waitForURL(/roadmap/);
    await expect(page.getByText('Improve onboarding').first()).toBeVisible();
    await page.goto(`${decision}?tab=decide`);
    await page.getByRole('button', { name: 'Create experiment' }).click();
    await page.waitForURL(/experiments\/.+/);
  });
  await test.step('16: export the report', async () => {
    await page.goto(`${decision}?tab=report`);
    for (const [name, magic] of [['PDF', '%PDF'], ['Word (DOCX)', 'PK'], ['PowerPoint', 'PK'], ['Markdown', '# ']] as const) {
      await page.getByRole('button', { name: /^(Download|Export)/ }).first().click();
      const [f] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name, exact: true }).click()]);
      expect((await readFile(await f.path())).subarray(0, magic.length).toString()).toBe(magic);
    }
  });
  await test.step('17 and 18: record the outcome and the lesson', async () => {
    await page.goto(decision.replace('/lab/', '/impact?decision='));
    await page.getByLabel(/ actual$/).first().fill('46');
    await page.getByLabel('Lessons').first().fill('Guided setup helped, but large files still fail.');
    await page.getByRole('button', { name: 'Record outcome' }).click();
    await nav('Decision Journal');
    await expect(page.getByText('large files still fail')).toBeVisible();
  });
  await test.step('19 and 20: refresh and find everything still there', async () => {
    await page.reload();
    await expect(page.getByText('large files still fail')).toBeVisible();
    await nav('PRD Studio');
    await expect(page.getByRole('table').getByText(/onboarding/i).first()).toBeVisible();
    await nav('Customer Discovery');
    await expect(page.getByText('12', { exact: true }).first()).toBeVisible();
  });
  expect(errors).toEqual([]);
});
