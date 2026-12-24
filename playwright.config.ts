import { defineConfig, devices } from '@playwright/test'
import {
  chromiumEnv,
  chromiumExecutablePath,
  chromiumLaunchArgs,
} from './e2e/browser'

/**
 * Screen-size and accessibility checks.
 *
 * The app must be perfect at 360, 768, 1280 and 1920 px, with no sideways
 * scrolling on any page at any size, and pass WCAG 2.2 AA in light, dark and
 * high contrast.
 */
const executablePath = await chromiumExecutablePath()
const launchArgs = await chromiumLaunchArgs()
const env = chromiumEnv()

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath,
      args: launchArgs,
      env,
    },
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: 'pnpm run dev --host 0.0.0.0 --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
