import { expect, test } from '@playwright/test';
import { SESSION_FILE } from './session.js';

test('open one browser session', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  // The first-use guide has been seen, so it stays out of every check but its own state.
  await page.evaluate(() => localStorage.setItem('beetle-design.review.guide', 'seen'));
  await page.context().storageState({ path: SESSION_FILE });
});
