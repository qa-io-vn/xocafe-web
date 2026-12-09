import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
import { NO_OUTSIDE_NAMES } from './tests/fonts-route.mjs';

/** The sub-path the site is served under (data/site.json), "/" at a domain root. */
const BASE_PATH = JSON.parse(readFileSync(new URL('./data/site.json', import.meta.url), 'utf8')).site.basePath;

const PORT = 4173;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results/artifacts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    // no test reaches an outside host: no name but localhost and 127.0.0.1 resolves in the browser (the fonts are
    // answered from fixtures before any lookup). The ordering page and the Zalo chat are one click away in many
    // tests, and this holds even where a test sets no guard of its own (tests/fonts-route.mjs)
    launchOptions: { args: [NO_OUTSIDE_NAMES] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  // Serves dist/ under site.basePath, as GitHub Pages does. Run "pnpm build" first.
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}${BASE_PATH}index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
