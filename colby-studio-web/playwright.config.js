import { defineConfig, devices } from '@playwright/test';
import os from 'os';
import path from 'path';

const API_PORT = 3101;
const WEB_PORT = 4199;

// Throwaway database, fresh every run, so the real bookings.db is never touched
const DB_PATH = path.join(os.tmpdir(), `colby-studio-e2e-${Date.now()}.db`);

export const SITE_PASSWORD = 'e2e-site-password';
export const ADMIN_PASSWORD = 'e2e-admin-password';

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.js', // not *.test.js, so vitest doesn't pick these up
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    timezoneId: 'America/New_York', // the studio's timezone; CI machines run in UTC
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      // The real API. NODE_ENV=test swaps Gmail for a fake mailer, and the empty values
      // stop the developer's server/.env from filling in real Gmail / Google Sheets settings.
      command: 'node index.js',
      cwd: '../server',
      url: `http://127.0.0.1:${API_PORT}/api/unlock`,
      reuseExistingServer: false,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: String(API_PORT),
        DB_PATH,
        SITE_PASSWORD,
        ADMIN_PASSWORD,
        GMAIL_USER: '',
        GMAIL_APP_PASSWORD: '',
        GOOGLE_SCRIPT_URL: '',
        STUDIO_EMAIL: 'studio@example.com',
        SECRETARY_EMAIL: '',
      },
    },
    {
      // The production build, served the way visitors get it
      command: `npm run build && npx vite preview --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { ...process.env, API_URL: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
