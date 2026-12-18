/* Browser checks against a running installation (the Compose stack with the sample project and
   one pushed project). Run inside the pinned Playwright container (see CONTEXT.md), never with
   browsers installed on the machine: the visual baselines are rendered there. */
import { defineConfig, devices } from '@playwright/test';
import { SESSION_FILE } from './session.js';

const baseURL = process.env.BEETLE_DESIGN_URL ?? 'http://127.0.0.1:4570';
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const afterSession = { dependencies: ['session'], use: { storageState: SESSION_FILE } };

export default defineConfig({
  testDir: '.',
  outputDir: '../dist/browser/results',
  snapshotPathTemplate: '{testDir}/baselines/{arg}{ext}',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { outputFolder: '../dist/browser/report', open: 'never' }]],
  expect: {
    // Small tolerance for anti-aliasing; a moved control or changed colour still fails.
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, threshold: 0.2, animations: 'disabled', caret: 'hide' },
  },
  use: { ...desktop, baseURL, colorScheme: 'dark', reducedMotion: 'reduce', timezoneId: 'UTC', locale: 'en-GB' },
  projects: [
    { name: 'session', testMatch: 'session.setup.ts' },
    {
      name: 'a11y',
      testMatch: ['checks/a11y.spec.ts', 'checks/keyboard.spec.ts', 'checks/verify-*.spec.ts'],
      ...afterSession,
    },
    { name: 'visual', testMatch: 'checks/visual.spec.ts', ...afterSession },
    { name: 'measure', testMatch: 'measure/*.spec.ts', timeout: 600_000, ...afterSession },
  ],
});
