import { test, expect } from '@playwright/test';

test.describe('Community Discovery & Profile Tabs', () => {
  test('can browse /discover, open a community profile, and switch tabs', async ({ page }) => {
    await page.goto('/discover');

    // Wait for communities to render on /discover
    const communityLinks = page.locator('a[href^="/community/"]');
    await expect(communityLinks.first()).toBeVisible({ timeout: 15000 });

    await communityLinks.first().click();
    await expect(page).toHaveURL(/\/community\//);

    // Verify accessible tabs exist and switch cleanly without errors
    const eventsTab = page.getByRole('tab', { name: /^Events/i }).first();
    await expect(eventsTab).toBeVisible({ timeout: 10000 });
    await eventsTab.click();

    const feedTab = page.getByRole('tab', { name: /Chat & Photos|^Feed/i }).first();
    if (await feedTab.isVisible()) {
      await feedTab.click();
    }

    const overviewTab = page.getByRole('tab', { name: /^Overview|^About/i }).first();
    if (await overviewTab.isVisible()) {
      await overviewTab.click();
    }
  });
});
