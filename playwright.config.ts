import { fileURLToPath } from 'node:url';

import { defineConfig, devices } from '@playwright/test';
import type { ConfigOptions } from '@nuxt/test-utils/playwright';

const serverPort = 3100;
const appBaseURL = process.env.NUXT_APP_BASE_URL ?? '/';
const basePath = appBaseURL.endsWith('/') ? appBaseURL : `${appBaseURL}/`;
const serverUrl = `http://127.0.0.1:${serverPort}${basePath}`;

export default defineConfig<ConfigOptions>({
  testDir: './test/e2e/browser',
  workers: 2,
  use: {
    nuxt: {
      rootDir: fileURLToPath(new URL('.', import.meta.url)),
      // A host disables the per-worker Nuxt build and server.
      host: serverUrl,
    },
  },
  webServer: {
    command: 'npm run build && node .output/server/index.mjs',
    url: serverUrl,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: {
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(serverPort),
      NUXT_APP_BASE_URL: appBaseURL,
    },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        permissions: ['clipboard-read', 'clipboard-write'],
      },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Pixel 5'],
        permissions: ['clipboard-read', 'clipboard-write'],
      },
    },
    {
      name: 'mobile-webkit',
      use: { ...devices['iPhone 13'] },
    },
  ],
});
