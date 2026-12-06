import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.PW_USE_PROD ? 3100 : 3000;

export default defineConfig({
  testDir: './tests',
  fullyParallel: false, // Run tests sequentially to avoid DB conflicts
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1, // Ensure tests run one by one to avoid state bleeding
  reporter: 'html',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'on-first-retry',
    video: 'retain-on-failure',
  },
  webServer: {
    command: process.env.PW_USE_PROD ? `npx next start -H 127.0.0.1 -p ${PORT}` : 'npm run dev',
    port: PORT,
    reuseExistingServer: !process.env.CI && !process.env.PW_USE_PROD,
    timeout: 120 * 1000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    }
  ]
});
