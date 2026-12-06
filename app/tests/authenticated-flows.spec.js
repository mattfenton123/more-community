import { test, expect } from '@playwright/test';

const TEST_EMAIL = (process.env.PW_TEST_EMAIL || '').trim();
const TEST_PASSWORD = (process.env.PW_TEST_PASSWORD || '').trim();
const HAS_CREDS = Boolean(TEST_EMAIL && TEST_PASSWORD);

/**
 * Authenticated End-to-End Test Suite (Read-Only on live data)
 *
 * Run with dedicated test account credentials:
 *   PW_USE_PROD=1 PW_TEST_EMAIL="test@example.com" PW_TEST_PASSWORD="..." npx playwright test tests/authenticated-flows.spec.js
 */
test.describe('Authenticated Member & Leader Flows', () => {
  test.skip(!HAS_CREDS, 'Set PW_TEST_EMAIL and PW_TEST_PASSWORD to run authenticated E2E flows');

  async function signIn(page) {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Email address').fill(TEST_EMAIL);
    await page.getByPlaceholder('Password', { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: /Sign In/i }).first().click();
    await expect(page).not.toHaveURL(/\/login/, { timeout: 20000 });
  }

  test('signs in and renders Settings (Weekly Digest switch), Privacy & Security, and Notifications cleanly', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await signIn(page);

    // Settings: Theme group + Weekly Digest switch
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('group', { name: /Color theme/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('switch', { name: /Toggle weekly local digest email/i })).toBeVisible({ timeout: 15000 });

    // Privacy & Security: semantic radiogroups + 2FA section
    await page.goto('/settings/security', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('radiogroup', { name: /Profile Visibility/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('radiogroup', { name: /Direct Messages/i })).toBeVisible();
    await expect(page.getByText(/Two-Factor Authentication/i)).toBeVisible();

    // Notifications & My Communities
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Notifications/i }).first()).toBeVisible({ timeout: 15000 });

    await page.goto('/my-communities', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /My Communities/i }).first()).toBeVisible({ timeout: 15000 });

    // Chat inbox stays authenticated
    await page.goto('/chat', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/chat/, { timeout: 15000 });

    expect(pageErrors).toEqual([]);
  });

  test('opens Event Studio and AI Event Cover Creator on top without z-index clipping (if leader)', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await signIn(page);
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // Only run the Event Studio + AI Cover modal check if this account leads a community
    const newEventBtn = page.getByRole('button', { name: /New Event|Create Event|Schedule Event/i }).first();
    const canCreateEvent = await newEventBtn.isVisible({ timeout: 8000 }).catch(() => false);
    if (!canCreateEvent) {
      expect(pageErrors).toEqual([]);
      return;
    }

    await newEventBtn.click();
    const aiCoverBtn = page.getByRole('button', { name: /Create with AI|Create Cover with AI/i }).first();
    await expect(aiCoverBtn).toBeVisible({ timeout: 15000 });
    await aiCoverBtn.click();

    const aiCoverDialog = page.getByRole('dialog', { name: /AI Event Cover Creator/i });
    await expect(aiCoverDialog).toBeVisible({ timeout: 15000 });

    // Regression guard: ensure AI Cover Creator always stacks above EventStudio & LeaderAICoPilot
    const zIndex = await aiCoverDialog.evaluate((el) => Number(window.getComputedStyle(el).zIndex || 0));
    expect(zIndex).toBeGreaterThanOrEqual(2147483500);

    // Dismiss cleanly without saving any live event
    await aiCoverDialog.getByRole('button', { name: /Close AI Cover Creator/i }).click();
    await expect(aiCoverDialog).toBeHidden();
    expect(pageErrors).toEqual([]);
  });
});
