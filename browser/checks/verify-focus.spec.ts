/* Verification of the viewer accessibility plan, focus and the dock: every Tab stop shows a focus
   indicator of 3:1 that nothing covers, over the screenshot and around the floating panels (WCAG
   2.4.7, 2.4.11, 1.4.11); panels give focus back to what opened them; every dialog keeps Tab
   inside; the dock that hides itself shows while focused and on touch. Both themes. */
import { expect, test, type Page } from '@playwright/test';
import { open, SCREENS, A11Y_SCREENS, type Screen } from '../screens.js';
import { inspect, installInspector } from './inspect.js';

const screen = (name: string): Screen => {
  const found = [...SCREENS, ...A11Y_SCREENS].find((s) => s.name === name);
  if (!found) throw new Error(`No screen ${name}`);
  return found;
};

/** Screens whose Tab order crosses the screenshot, a panel, a popover or a dialog. */
const TAB_SCREENS = [
  'home',
  'home-add-project',
  'review',
  'review-comments',
  'review-comment-link',
  'review-queue',
  'review-compare-swipe',
  'matrix',
  'findings',
  'installation-viewers-local',
];

const DIALOGS: [string, string | RegExp][] = [
  ['home-add-project', 'Add project'],
  ['home-remove-project', 'Remove Release Smoke?'],
  ['home-upload-playwright', 'Import Playwright output'],
  ['home-upload-refused', 'Cannot import this archive'],
  ['review-guide', 'Guide'],
  ['review-shortcuts-remap', 'Keyboard shortcuts'],
  ['review-export', 'Export comments'],
];

/** Presses Tab up to `limit` times and inspects focus at each stop; stops when focus comes round. */
async function walk(page: Page, limit: number): Promise<{ stops: number; problems: string[] }> {
  const problems: string[] = [];
  const seen = new Set<string>();
  let stops = 0;
  for (; stops < limit; stops++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => {
      const el = document.activeElement as (HTMLElement & { __stop?: string }) | null;
      if (!el || el === document.body) return '';
      el.__stop ??= Math.random().toString(36).slice(2);
      return el.__stop;
    });
    if (seen.has(id)) break;
    seen.add(id);
    const problem = await inspect(page, 'focusProblem');
    if (problem) problems.push(problem);
  }
  return { stops, problems };
}

test.beforeEach(async ({ page }) => installInspector(page));

for (const scheme of ['dark', 'light'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });
    for (const name of TAB_SCREENS) {
      test(`focus is visible and uncovered at every Tab stop: ${name}`, async ({ page }) => {
        await open(page, screen(name));
        const { stops, problems } = await walk(page, 50);
        expect(stops).toBeGreaterThan(2);
        expect(problems).toEqual([]);
      });
    }
  });
}

for (const [name, title] of DIALOGS) {
  test(`dialog keeps Tab and Shift+Tab off the page behind it: ${name}`, async ({ page }) => {
    await open(page, screen(name));
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    // Focus stays in the dialog, or leaves the document for the browser's own controls; it never
    // reaches the page behind.
    const where = () =>
      dialog.evaluate((d) => {
        const at = document.activeElement;
        if (!at || at === document.body) return 'browser';
        return d.contains(at) ? 'dialog' : `behind: ${at.getAttribute('aria-label') ?? at.textContent}`;
      });
    let inside = 0;
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let n = 0; n < 12; n++) {
        await page.keyboard.press(key);
        const at = await where();
        expect(at, `${key} ${n + 1}`).toMatch(/^(dialog|browser)$/);
        if (at === 'dialog') inside++;
        if (at === 'dialog') expect(await inspect(page, 'focusProblem')).toBeUndefined();
      }
    }
    expect(inside).toBeGreaterThan(12);
  });
}

test('panels and popovers give focus back to the control that opened them', async ({ page }) => {
  await open(page, screen('review'));
  const openers: [RegExp, (p: Page) => ReturnType<Page['getByRole']>][] = [
    [/^Comments/, (p) => p.getByRole('region', { name: /^Comments on/ })],
    [/^Case \d+ \/ \d+/, (p) => p.getByRole('list', { name: 'Cases, in review order' })],
    [/, (not reviewed|approved|changes requested)/i, (p) => p.locator('#case-details')],
  ];
  for (const [name, panel] of openers) {
    const button = page.getByRole('button', { name });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(button, `focus back on ${name}`).toBeFocused();
  }
});

/** Unpins the dock and moves the pointer away, so it hides until wanted. */
async function hideDock(page: Page) {
  await page.getByRole('button', { name: 'Pin the dock' }).click();
  await expect(page.getByRole('button', { name: 'Pin the dock' })).toHaveAttribute('aria-pressed', 'false');
  // Focus in the dock keeps it shown: take it away, and the pointer too.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(700, 120);
  await expect(page.locator('.rv-dock')).toHaveCSS('opacity', '0');
}

test('the hidden dock shows while it has focus, and Tab reaches every control in it', async ({ page }) => {
  await open(page, screen('review'));
  await hideDock(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const dock = page.getByRole('group', { name: 'View' });
  for (let n = 0; n < 60 && (await dock.locator(':focus').count()) === 0; n++) await page.keyboard.press('Tab');
  await expect(dock.locator(':focus')).toHaveCount(1);
  await expect(page.locator('.rv-dock')).toHaveCSS('opacity', '1');
  const controls = await dock.locator('button:not([disabled]), select').count();
  for (let n = 1; n < controls; n++) {
    expect(await inspect(page, 'focusProblem')).toBeUndefined();
    await page.keyboard.press('Tab');
  }
  await expect(dock.getByRole('button', { name: 'Pin the dock' })).toBeFocused();
  // Focus mode hides every control but the screenshot; f brings them back.
  await page.keyboard.press('f');
  await expect(page.locator('.rv-dock')).toBeHidden();
  await page.keyboard.press('f');
  await expect(page.locator('.rv-dock')).toBeVisible();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1180, height: 820 } });

  test('a tap on the hidden dock shows it without pressing a control; a second tap acts', async ({ page }) => {
    await open(page, screen('review'));
    await page.getByRole('button', { name: 'Pin the dock' }).tap();
    await expect(page.getByRole('button', { name: 'Pin the dock' })).toHaveAttribute('aria-pressed', 'false');
    // A tap on the surround beside the screenshot moves the touch away from the dock, which hides.
    await page.touchscreen.tap(12, 450);
    await expect(page.locator('.rv-dock')).toHaveCSS('opacity', '0');
    const pressed = () =>
      page
        .locator('.rv-dock [aria-pressed="true"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? el.textContent ?? ''));
    const before = { url: page.url(), pressed: await pressed() };
    // Where the first hidden control is: a tap there shows the dock and changes nothing.
    const first = await page.locator('.rv-dock button').first().boundingBox();
    if (!first) throw new Error('No dock control');
    await page.touchscreen.tap(first.x + first.width / 2, first.y + first.height / 2);
    await expect(page.locator('.rv-dock')).toHaveCSS('opacity', '1');
    expect({ url: page.url(), pressed: await pressed() }).toEqual(before);
    await page.getByRole('button', { name: 'Width', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Width', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });
});
