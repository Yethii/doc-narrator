import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testIgnore: '**/._*',
  timeout: 120000,
  expect: { timeout: 30000 },
  workers: 1,
  use: {
    actionTimeout: 15000,
    baseURL: process.env.TEST_URL || 'http://127.0.0.1:4184',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: 'npm run preview -- --port 4184 --strictPort',
        url: 'http://127.0.0.1:4184',
        reuseExistingServer: true,
        timeout: 60000,
      },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium', hasTouch: true, viewport: { width: 1440, height: 970 } },
    },
    {
      name: 'webkit',
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      },
    },
  ],
})
