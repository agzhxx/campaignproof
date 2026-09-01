import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
      grep: /accessibility/,
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command:
            'API_PORT=3101 WEB_ORIGIN=http://127.0.0.1:3100 pnpm --filter @campaignproof/api dev',
          url: 'http://127.0.0.1:3101/api/health/live',
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
        {
          command:
            'WEB_PORT=3100 NEXT_PUBLIC_API_URL=http://127.0.0.1:3101 pnpm --filter @campaignproof/web dev',
          url: 'http://127.0.0.1:3100',
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      ],
});
