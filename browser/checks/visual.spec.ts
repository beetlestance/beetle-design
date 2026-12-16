/* Screenshots of every screen and open state, compared with the committed baselines in
   `browser/baselines/`. Baselines are rendered in the pinned Playwright container (CONTEXT.md). */
import { expect, test } from '@playwright/test';
import { open, SCREENS } from '../screens.js';

for (const screen of SCREENS) {
  test(`visual: ${screen.name}`, async ({ page }) => {
    await open(page, screen);
    // Arrival times depend on when the stack started. Behind a modal dialog (inert) they are
    // hidden instead, so the mask is not drawn over the dialog.
    await page.evaluate(() => {
      for (const time of document.querySelectorAll<HTMLElement>('[inert] time')) time.style.visibility = 'hidden';
    });
    const mask = [page.locator('time:not([inert] time)')];
    await expect(page).toHaveScreenshot(`${screen.name}.png`, { mask });
  });
}
