import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('critical manager onboarding and campaign workflow', async ({ page }) => {
  const nonce = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const creatorEmail = `e2e-creator-${nonce}@example.test`;

  await page.goto('/register');
  await page.getByLabel('Your name').fill('E2E Manager');
  await page
    .getByLabel('Email address')
    .fill(`e2e-manager-${nonce}@example.test`);
  await page.getByLabel('Password').fill('e2e secure manager passphrase');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Organisation name').fill(`E2E Agency ${nonce}`);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(
    page.getByRole('heading', { name: 'Workspace ready' }),
  ).toBeVisible();

  await page.goto('/app/campaigns');
  await expect(
    page.getByRole('heading', { name: 'Campaign operations' }),
  ).toBeVisible();
  await page.getByLabel('Brand name').fill('E2E Brand');
  await page.getByRole('button', { name: 'Add brand' }).click();
  await expect(page.getByText('1', { exact: true }).first()).toBeVisible();

  await page.getByLabel('Creator name').fill('E2E Creator');
  await page.getByLabel('Creator login email').fill(creatorEmail);
  await page.getByRole('button', { name: 'Add creator' }).click();
  await page.getByLabel('Campaign brand').selectOption({ label: 'E2E Brand' });
  await page.getByLabel('Campaign name').fill('E2E Launch');
  await page
    .getByLabel('Campaign objective')
    .fill('Verify the critical manager workflow.');
  await page.getByLabel('Required disclosure').fill('#ad');
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { name: 'E2E Launch' })).toBeVisible();

  await page
    .getByLabel('Assignment campaign')
    .selectOption({ label: 'E2E Launch' });
  await page
    .getByLabel('Assignment creator')
    .selectOption({ label: 'E2E Creator' });
  await page.getByLabel('Deliverable title').fill('Launch Reel');
  await page.getByLabel('Deliverable format').fill('REEL');
  await page.getByLabel('Assignment fee in minor units').fill('500000');
  await page.getByRole('button', { name: 'Create invitation' }).click();
  await expect(page.getByText('Creator invitation ready')).toBeVisible();
});

test('seeded demo accounts can sign in without manual setup', async ({
  page,
}) => {
  for (const email of [
    'manager@demo.campaignproof.local',
    'creator@demo.campaignproof.local',
  ]) {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill('CampaignProofDemo2026!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
      page.getByRole('heading', { name: 'Welcome back' }),
    ).toBeVisible();
  }
});

test('accessibility: public and onboarding screens have no detectable violations', async ({
  page,
}) => {
  for (const route of ['/', '/login', '/register']) {
    await page.goto(route);
    await expect(page.locator('main')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, `${route} accessibility violations`).toEqual([]);
  }
});
