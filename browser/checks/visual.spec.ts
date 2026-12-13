/* Screenshots of every screen and open state, compared with the committed baselines in
   `browser/baselines/`. Baselines are rendered in the pinned Playwright container (CONTEXT.md). */
import { expect, test } from '@playwright/test';
import { open, SCREENS } from '../screens.js';

for (const screen of SCREENS) {
  test(`visual: ${screen.name}`, async ({ page }) => {
    await open(page, screen);
    // Arrival times depend on when the stack started; push commands name the installation's port.
    const mask = [page.locator('time'), page.locator('.cmd code', { hasText: ' --to ' })];
    await expect(page).toHaveScreenshot(`${screen.name}.png`, { mask });
  });
}
