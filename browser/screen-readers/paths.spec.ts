/* The screen-reader paths (paths.ts) with Guidepup's screen reader for this machine: VoiceOver on
   macOS, NVDA on Windows. Each run's spoken phrases are saved, passed or failed. */
import { screenReaderTest as test } from '@guidepup/playwright';
import { Ear } from './heard.js';
import { PATHS } from './paths.js';

test.beforeEach(async ({ page }) => {
  // The first-use guide would open over Review; it is checked elsewhere.
  await page.addInitScript(() => localStorage.setItem('beetle-design.review.guide', 'seen'));
});

for (const path of PATHS) {
  test(path.title, async ({ page, screenReader }, info) => {
    const ear = new Ear(screenReader);
    try {
      await path.run(page, ear);
    } finally {
      await ear.save(info);
    }
  });
}
