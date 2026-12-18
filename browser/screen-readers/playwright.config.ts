/* Screen-reader runs (.github/workflows/screen-readers.yml): VoiceOver with Safari's engine
   (WebKit) on macOS and NVDA with Firefox on Windows, through Guidepup. No Docker: the config
   starts the built backend (dist/backend, a fresh data folder, the sample on) and serves dist/web
   with `vite preview`, which proxies /api as the dev server does. Run `npm run build` first. Never
   run on a workstation whose screen reader is in use: Guidepup drives the real one. */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devices } from '@playwright/test';
import { withGuidepup } from '@guidepup/playwright';
import { ORIGIN } from './install.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'dist', 'screen-readers');

const backend = {
  command: 'node dist/backend/main.js',
  cwd: root,
  url: 'http://127.0.0.1:4571/api/v1/health',
  reuseExistingServer: false,
  timeout: 120_000,
  stdout: 'pipe' as const,
  env: {
    BEETLE_DESIGN_DATA: join(out, 'data'),
    BEETLE_DESIGN_SAMPLE: 'on',
    BEETLE_DESIGN_SAMPLE_DIR: join(root, 'backend', 'sample'),
    BEETLE_DESIGN_LISTEN_HOST: '127.0.0.1',
    BEETLE_DESIGN_ORIGIN: ORIGIN,
  },
};

const web = {
  command:
    'node node_modules/vite/bin/vite.js preview --config web/vite.config.ts --host 127.0.0.1 --port 4570 --strictPort',
  cwd: root,
  url: `${ORIGIN}/`,
  reuseExistingServer: false,
  timeout: 60_000,
};

export default withGuidepup({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: join(out, 'results'),
  globalSetup: './install.ts',
  webServer: [backend, web],
  forbidOnly: Boolean(process.env.CI),
  // A screen reader is a shared, slow singleton: one more try on CI, as Guidepup's own runs do.
  retries: process.env.CI ? 1 : 0,
  timeout: 5 * 60_000,
  reportSlowTests: null,
  reporter: [['list'], ['html', { outputFolder: join(out, 'report'), open: 'never' }]],
  use: { baseURL: ORIGIN, locale: 'en-GB', timezoneId: 'UTC', trace: 'retain-on-failure', video: 'retain-on-failure' },
  projects: [
    { name: 'voiceover', use: { ...devices['Desktop Safari'] } },
    { name: 'nvda', use: { ...devices['Desktop Firefox'] } },
  ],
});
