import { expect, test } from '@playwright/test';
import { SESSION_FILE } from './session.js';

test('open one browser session', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  await page.context().storageState({ path: SESSION_FILE });
});
