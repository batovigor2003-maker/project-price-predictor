import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3101';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL, ...devices['Desktop Chrome'] },
  webServer: {
    command: 'pnpm exec next start --hostname 127.0.0.1 --port 3101',
    url: `${baseURL}/health`,
    env: {
      DASHBOARD_USER: 'test',
      DASHBOARD_PASSWORD: 'test-only-password',
      ENABLE_FLIGHT_SEARCH: '1',
      AIRHINT_LIMIT_KEY_DIR: mkdtempSync(join(tmpdir(), 'checkbilet-limit-')),
      AIRHINT_API_KEY: 'unused-in-limit-test',
    },
  },
});
