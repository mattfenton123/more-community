import { test, expect } from '@playwright/test';

test.describe('Security Headers, CSP, API Gates & UX Polish', () => {
  test('serves HSTS, CSP and security headers without browser CSP violations on core routes', async ({ page }) => {
    const cspViolations = [];
    await page.addInitScript(() => {
      window.__cspViolations = [];
      window.addEventListener('securitypolicyviolation', (e) => {
        window.__cspViolations.push({
          blockedURI: e.blockedURI,
          violatedDirective: e.violatedDirective,
          effectiveDirective: e.effectiveDirective,
        });
      });
    });

    for (const route of ['/discover', '/events', '/login']) {
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response, `Response missing for ${route}`).toBeTruthy();
      const headers = response.headers();
      expect(headers['strict-transport-security']).toContain('max-age=');
      expect(headers['content-security-policy']).toContain("frame-ancestors 'self'");
      expect(headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

      await page.waitForTimeout(1200);
      const violations = await page.evaluate(() => window.__cspViolations || []);
      for (const v of violations) {
        cspViolations.push({ route, ...v });
      }
    }

    expect(cspViolations, `Unexpected CSP violations: ${JSON.stringify(cspViolations)}`).toEqual([]);
  });

  test('allows mobile pinch-to-zoom and prevents horizontal overflow on 375px screens', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    await page.goto('/discover', { waitUntil: 'domcontentloaded' });
    const viewportContent = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewportContent).toContain('width=device-width');
    expect(viewportContent).not.toContain('user-scalable=0');
    expect(viewportContent).not.toContain('maximum-scale=1');

    await page.waitForTimeout(1500);
    const discoverOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(discoverOverflow).toBeLessThanOrEqual(2);

    await page.goto('/events', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const eventsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(eventsOverflow).toBeLessThanOrEqual(2);
  });

  test('persists Discover search filters in URL across reload', async ({ page }) => {
    await page.goto('/discover', { waitUntil: 'domcontentloaded' });
    const searchInput = page.getByPlaceholder(/Search groups/i);
    await expect(searchInput).toBeVisible({ timeout: 15000 });
    await searchInput.fill('walking');
    await page.waitForTimeout(300);
    expect(page.url()).toContain('q=walking');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByPlaceholder(/Search groups/i)).toHaveValue('walking', { timeout: 15000 });
  });

  test('renders Not Found states for missing public event/community IDs and protects /profile & /chat routes', async ({ page }) => {
    await page.goto('/events/non-existent-event-test-999999', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Event Not Found/i })).toBeVisible({ timeout: 15000 });

    await page.goto('/community/non-existent-community-test-999999', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Community Not Found/i })).toBeVisible({ timeout: 15000 });

    await page.goto('/profile/non-existent-member-test-999999', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });

    await page.goto('/chat/non-existent-community-test-999999/general', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });

    // Regression guard: /community/[id]/admin must NEVER be treated as a public route
    await page.goto('/community/more-community-walks/admin', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  });

  test('exposes Dark, Light, and Auto theme options on /settings', async ({ page }) => {
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    const themeGroup = page.getByRole('group', { name: /Color theme/i });
    await expect(themeGroup).toBeVisible({ timeout: 15000 });
    await expect(themeGroup.getByRole('button', { name: 'Dark' })).toBeVisible();
    await expect(themeGroup.getByRole('button', { name: 'Light' })).toBeVisible();
    await expect(themeGroup.getByRole('button', { name: 'Auto' })).toBeVisible();
  });

  test('gates private user calendar feeds without a valid token', async ({ request }) => {
    const res = await request.get('/api/calendar/user/00000000-0000-0000-0000-000000000000');
    expect([401, 403, 404]).toContain(res.status());
  });

  test('serves robots.txt, dynamic sitemap.xml, and hardened sw.js', async ({ request }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Disallow: /api/');
    expect(robotsText).toContain('Disallow: /dashboard');
    expect(robotsText).toContain('/sitemap.xml');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain('<urlset');
    expect(sitemapXml).toContain('/discover</loc>');
    expect(sitemapXml).toContain('/events</loc>');

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText).toMatch(/more-community-v\d+/);
    expect(swText).toContain('NO_CACHE_NAV_PREFIXES');
  });

  test('exposes /api/health and guards monitoring, digest cron, and unsubscribe routes', async ({ request }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.status).toBe('ok');
    expect(healthJson.db).toBe('ok');
    expect(typeof healthJson.dbLatencyMs).toBe('number');

    const badErrRes = await request.post('/api/monitoring/error', { data: {} });
    expect(badErrRes.status()).toBe(400);

    const badUnsubRes = await request.get('/api/email/unsubscribe?token=not-a-valid-token');
    expect(badUnsubRes.status()).toBe(400);

    const cronRes = await request.get('/api/cron/weekly-digest');
    expect([401, 503]).toContain(cronRes.status());

    const leaderPulseRes = await request.get('/api/cron/leader-pulse');
    expect([401, 503]).toContain(leaderPulseRes.status());

    // Regression guards: live-update and semantic auto-embed endpoints require authentication
    const liveUpdateRes = await request.post('/api/events/live-update', {
      data: { eventId: 'test', message: 'hi' },
    });
    expect(liveUpdateRes.status()).toBe(401);

    const semanticPatchRes = await request.patch('/api/search/semantic', {
      data: { communityId: 'more-community-walks' },
    });
    expect(semanticPatchRes.status()).toBe(401);
  });
});
