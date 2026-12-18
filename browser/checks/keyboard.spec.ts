/* Keyboard paths of the viewer accessibility plan: Tab reaches the main controls in order, the
   Matrix moves by arrow keys (ARIA grid) and magnifies with z, and Escape closes every panel,
   returning focus; `?` opens the guide on every screen; Compare with is a menu button and the
   Swipe handle a slider; Help is a menu button and Keyboard shortcuts a dialog whose Alt+Shift
   alternatives go by the key's place; Place pin moves a point with arrow keys. */
import { expect, test, type Page } from '@playwright/test';
import { open, SCREENS, type Screen } from '../screens.js';

const screen = (name: string): Screen => {
  const found = SCREENS.find((s) => s.name === name);
  if (!found) throw new Error(`No screen ${name}`);
  return found;
};

/** The accessible-ish name of the focused element: its label, else its text. */
const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return '';
    return (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  });

/** Presses Tab `count` times from the start of the page and lists where focus went. */
async function tabStops(page: Page, count: number): Promise<string[]> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const stops: string[] = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    stops.push(await focusedName(page));
  }
  return stops;
}

/** `wanted` appear in `stops` in this order (other stops may sit between them). */
function expectInOrder(stops: string[], wanted: RegExp[]) {
  let from = 0;
  for (const pattern of wanted) {
    const at = stops.findIndex((stop, i) => i >= from && pattern.test(stop));
    expect(at, `${pattern} after stop ${from} in ${JSON.stringify(stops)}`).toBeGreaterThanOrEqual(0);
    from = at + 1;
  }
}

test('Home: Tab reaches the chrome, Add project and every project', async ({ page }) => {
  await open(page, screen('home'));
  const stops = await tabStops(page, 12);
  const chrome = [/^Beetle Design$/, /^Docs$/, /^Switch to (light|dark) theme$/, /^Add project$/];
  expectInOrder(stops, chrome);
  // Projects are listed by most recent activity, which the pushes decide: each project, then
  // its Remove, after Add project, in whichever order Home lists them.
  const projects = stops.slice(stops.findIndex((stop) => /^Add project$/.test(stop)) + 1);
  expectInOrder(projects, [/^Release Smoke$/, /^Remove Release Smoke$/]);
  expectInOrder(projects, [/^Sample: Mossy$/, /^Remove Sample: Mossy$/]);
});

test('Review: Tab reaches the path, the screens, the review loop and the dock', async ({ page }) => {
  await open(page, screen('review'));
  const stops = await tabStops(page, 40);
  expectInOrder(stops, [
    /^All projects$/,
    /^Review$/,
    /^Matrix$/,
    /^Switch to (light|dark) theme$/,
    /^Help$/,
    /^Comments/,
    /^Case \d+ \/ \d+/,
    /^Approve$/,
  ]);
});

test('Compare with: the menu opens from the keyboard, arrows move, Escape returns to the button', async ({ page }) => {
  await open(page, screen('review'));
  const button = page.getByRole('button', { name: 'Compare with an earlier revision' });
  await button.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Compare with' });
  await expect(menu.getByRole('menuitemradio').first()).toBeFocused();
  // Stop comparing is listed only while comparing; the sample has one earlier revision.
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitemradio').last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(menu.getByRole('menuitemradio').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemradio').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cmp-status')).toBeVisible();
});

test('Swipe: the handle is a slider; arrows move it 5%, Home and End to the ends', async ({ page }) => {
  await open(page, screen('review-compare-swipe'));
  const handle = page.getByRole('slider', { name: /^Swipe between/ });
  await handle.focus();
  const start = Number(await handle.getAttribute('aria-valuenow'));
  await page.keyboard.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow', String(Math.min(100, start + 5)));
  await page.keyboard.press('Home');
  await expect(handle).toHaveAttribute('aria-valuenow', '0');
  await page.keyboard.press('End');
  await expect(handle).toHaveAttribute('aria-valuenow', '100');
  // The case did not move: arrows belong to the slider while it has focus.
  await expect(page.locator('.cmp-status')).toContainText(/changed/i);
});

test('Matrix: arrow keys move focus cell by cell', async ({ page }) => {
  await open(page, screen('matrix'));
  const cells = page.getByRole('gridcell');
  await cells.first().focus();
  const at = () =>
    page.evaluate(() => ({
      role: document.activeElement?.getAttribute('role'),
      col: document.activeElement?.getAttribute('aria-colindex'),
      row: document.activeElement?.closest('[role="row"]')?.getAttribute('aria-rowindex'),
    }));
  const start = await at();
  expect(start.role).toBe('gridcell');
  await page.keyboard.press('ArrowRight');
  expect(await at()).toEqual({ ...start, col: String(Number(start.col) + 1) });
  await page.keyboard.press('ArrowLeft');
  expect(await at()).toEqual(start);
  await page.keyboard.press('ArrowDown');
  const below = await at();
  expect(below.role).toBe('gridcell');
  expect(Number(below.row)).toBeGreaterThan(Number(start.row));
  await page.keyboard.press('End');
  expect(Number((await at()).col)).toBeGreaterThan(Number(start.col));
});

test('Matrix: z magnifies the focused cell; / focuses the filter search; Escape leaves each', async ({ page }) => {
  await open(page, screen('matrix'));
  await page.getByRole('gridcell').first().focus();
  await page.keyboard.press('z');
  await expect(page.getByRole('status')).toHaveText(/^Magnifier: /);
  await expect(page.locator('.mx-loupe')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.mx-loupe')).toBeHidden();
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox', { name: 'Search cases' })).toBeFocused();
  // At desktop width the panel stays open; Escape returns focus to the grid.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Filters' })).toBeVisible();
  await expect(page.getByRole('gridcell').and(page.locator('[tabindex="0"]'))).toBeFocused();
});

test('Add project keeps Tab inside; Escape closes it and returns focus to its button', async ({ page }) => {
  await open(page, screen('home-add-project'));
  const dialog = page.getByRole('dialog', { name: 'Add project' });
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add project' })).toBeFocused();
});

test('Import Playwright output keeps Tab inside; Escape closes it and returns focus to Add project', async ({
  page,
}) => {
  await open(page, screen('home-upload-playwright'));
  const dialog = page.getByRole('dialog', { name: 'Import Playwright output' });
  await expect(dialog.getByLabel('Project')).toBeFocused();
  for (let n = 0; n < 6; n++) {
    await page.keyboard.press('Tab');
    await expect(dialog.locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add project' })).toBeFocused();
});

test('Remove asks in a dialog that keeps focus inside; Escape cancels and focus returns', async ({ page }) => {
  await open(page, screen('home-remove-project'));
  const dialog = page.getByRole('dialog', { name: 'Remove Release Smoke?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Remove project' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Remove project' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Remove Release Smoke' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Release Smoke' })).toBeVisible();
});

test('Escape closes the comments panel and the case list', async ({ page }) => {
  await open(page, screen('review-comments'));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: /^Comments on/ })).toBeHidden();
  await page.getByRole('button', { name: /^Case \d+ \/ \d+/ }).click();
  const list = page.getByRole('list', { name: 'Cases, in review order' });
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
});

test('Export comments opens with e on Close, and Escape returns focus to its button', async ({ page }) => {
  await open(page, screen('review-queue'));
  const entry = page.getByRole('button', { name: 'Export comments' });
  await entry.focus();
  await page.keyboard.press('e');
  const dialog = page.getByRole('dialog', { name: 'Export comments' });
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(entry).toBeFocused();
});

test('The guide opens with ?, keeps focus on its buttons, and Escape returns focus', async ({ page }) => {
  await open(page, screen('review'));
  const button = page.getByRole('button', { name: 'Help' });
  await button.focus();
  await page.keyboard.press('?');
  const guide = page.getByRole('dialog', { name: 'Guide' });
  await expect(guide.getByRole('button', { name: 'Next' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(guide).toContainText('Step 2 of 5');
  await page.keyboard.press('Shift+Tab');
  await expect(guide.getByRole('button', { name: 'Back' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();
  await expect(button).toBeFocused();
});

test('? opens the guide at the screens step on Matrix, Coverage and Findings', async ({ page }) => {
  for (const name of ['matrix', 'coverage', 'findings']) {
    await open(page, screen(name));
    const button = page.getByRole('button', { name: 'Help' });
    await button.focus();
    await page.keyboard.press('?');
    const guide = page.getByRole('dialog', { name: 'Guide' });
    await expect(guide).toContainText('Step 2 of 5');
    await expect(guide.getByRole('button', { name: 'Next' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(guide).toBeHidden();
    await expect(button).toBeFocused();
  }
});

test('Help is a menu button: Enter opens it on Guide, Escape returns to the button', async ({ page }) => {
  await open(page, screen('review'));
  const button = page.getByRole('button', { name: 'Help' });
  await button.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Help' });
  await expect(menu.getByRole('menuitem', { name: 'Guide' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Keyboard shortcuts' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Show labels' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
});

test('Keyboard shortcuts: Tab stays inside; with single keys off, Alt+Shift+key works by its place', async ({
  page,
}) => {
  await open(page, screen('review'));
  const button = page.getByRole('button', { name: 'Help' });
  await button.click();
  await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click();
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeFocused();
  await dialog.getByRole('switch', { name: 'Single-key shortcuts' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  const cases = page.getByRole('list', { name: /^Cases/ });
  await page.keyboard.press('l');
  await expect(cases).toBeHidden();
  await page.keyboard.press('Alt+Shift+KeyL');
  await expect(cases).toBeVisible();
});

test('Place pin: arrows move the point, Shift by one pixel, Enter places it, Escape returns to the box', async ({
  page,
}) => {
  await open(page, screen('review'));
  await page.getByRole('button', { name: 'Comment on this screenshot' }).waitFor();
  await page.keyboard.press('c');
  const form = page.getByRole('form', { name: 'New comment' });
  await expect(form.getByRole('textbox')).toBeFocused();
  // From the text, Shift+Tab reaches Place pin; Enter starts placing.
  const place = form.getByRole('button', { name: 'Place pin' });
  await page.keyboard.press('Shift+Tab');
  await expect(place).toBeFocused();
  await page.keyboard.press('Enter');
  const point = page.getByRole('application', { name: 'Pin point' });
  await expect(point).toBeFocused();
  await expect(point).toHaveCSS('outline-style', 'solid');
  const status = page.locator('.rv-saved [role="status"]');
  const at = async () => {
    const match = /^Pin at (\d+), (\d+)$/.exec((await status.textContent()) ?? '');
    expect(match).not.toBeNull();
    return { x: Number(match?.[1]), y: Number(match?.[2]) };
  };
  const start = await at();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(status).toHaveText(`Pin at ${start.x + 10}, ${start.y + 1}`);
  // Nothing covers the focused point: the comment box and the dock float elsewhere.
  const box = await point.boundingBox();
  const top = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x as number, y as number)?.className,
    [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2],
  );
  expect(top).toBe('pin-cross');
  // Escape goes back to the comment box, without a pin, focus on Place pin.
  await page.keyboard.press('Escape');
  await expect(point).toBeHidden();
  await expect(form).toBeVisible();
  await expect(place).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(point).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  const text = form.getByRole('textbox', { name: `Comment pinned at ${start.x - 10}, ${start.y}` });
  await expect(text).toBeFocused();
  await expect(page.locator('.pin.is-draft')).toBeVisible();
  // The comment box closes unsent.
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
});
