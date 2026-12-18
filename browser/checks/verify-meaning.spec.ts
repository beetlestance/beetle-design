/* Verification of the viewer accessibility plan, what is said and shown: status in words as well as
   colour (WCAG 1.4.1), names and states of the review controls, the screenshot's text alternative,
   text for pins and findings, announcements when a case opens and a decision is saved (4.1.3), and
   hover labels that can be dismissed, hovered and stay (1.4.13). */
import { expect, test, type Page, type Route } from '@playwright/test';
import { COMMENTED_SHOT } from '../comments.js';
import { open, SCREENS, type Screen } from '../screens.js';
import { inspect, installInspector } from './inspect.js';

const screen = (name: string): Screen => {
  const found = SCREENS.find((s) => s.name === name);
  if (!found) throw new Error(`No screen ${name}`);
  return found;
};

const STATUS_SCREENS = [
  'home',
  'review',
  'review-comment-link',
  'review-queue',
  'review-compare',
  'matrix',
  'matrix-filters',
  'coverage',
  'findings',
];

test.beforeEach(async ({ page }) => installInspector(page));

for (const scheme of ['dark', 'light'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });
    for (const name of STATUS_SCREENS) {
      test(`status is in words, not colour only: ${name}`, async ({ page }) => {
        await open(page, screen(name));
        expect(await inspect(page, 'colourOnly')).toEqual([]);
      });
    }
  });
}

test('review controls say what they are and what state they are in', async ({ page }) => {
  await open(page, screen('review'));
  const pressedIn = (group: string) =>
    page
      .getByRole('group', { name: group })
      .locator('[aria-pressed="true"]')
      .evaluateAll((els) => els.length);
  // One choice pressed in each dock group, as the screen shows.
  for (const group of ['Skin (s)', 'Viewport (v)', 'Size', 'Surround (g)']) expect(await pressedIn(group)).toBe(1);
  await expect(page.getByRole('button', { name: 'Fit' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Pin the dock' })).toHaveAttribute('aria-pressed', 'true');
  // Buttons that open something say whether it is open.
  const help = page.getByRole('button', { name: 'Help' });
  await expect(help).toHaveAttribute('aria-expanded', 'false');
  await help.click();
  await expect(help).toHaveAttribute('aria-expanded', 'true');
  const labels = page.getByRole('menuitemcheckbox', { name: 'Show labels' });
  await expect(labels).toHaveAttribute('aria-checked', 'false');
  await labels.click();
  await expect(page.locator('html[data-labels="on"]')).toBeAttached();
  const position = page.getByRole('button', { name: /^Case \d+ \/ \d+, all cases$/ });
  await expect(position).toHaveAttribute('aria-expanded', 'false');
  // Shortcut keys are given to assistive technology as they are pressed now.
  await expect(page.getByRole('button', { name: 'Next case' })).toHaveAttribute('aria-keyshortcuts', /\bj\b/);
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveAttribute('aria-pressed', /true|false/);
});

test('the screenshot has a text alternative naming the case, skin and viewport', async ({ page }) => {
  await open(page, screen('review'));
  const shot = page.getByRole('main', { name: 'Screenshot' }).locator('img').first();
  await expect(shot).toHaveAttribute('alt', /^Screenshot of .*inbox.*(Light|Dark).*(Desktop|Phone)/i);
  await open(page, screen('review-compare'));
  const alts = await page
    .getByRole('main', { name: 'Screenshot' })
    .locator('img')
    .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('alt') ?? '(none)'));
  expect(alts.length).toBeGreaterThan(1);
  for (const alt of alts) expect(alt).toMatch(/^(Before|After|Screenshot of|Board)\b.+/);
});

test('pins and findings have text: the comment list names each pin, finding marks name the rule', async ({ page }) => {
  await open(page, screen('review-comment-link'));
  const pins = await page.locator('.pin:not(.is-draft)').allTextContents();
  expect(pins.length).toBeGreaterThan(0);
  const panel = page.getByRole('region', { name: /^Comments on/ });
  for (const n of pins) {
    const item = panel.getByRole('listitem', { name: new RegExp(`^Comment ${n}, `) });
    await expect(item).toContainText(/pinned at \d+, \d+/);
  }
  await page.goto(`/projects/_sample/review?case=inbox&shot=${COMMENTED_SHOT}`);
  const mark = page.getByRole('button', {
    name: /^Finding color-contrast, (critical|serious|moderate|minor): details$/,
  });
  await expect(mark.first()).toBeVisible();
  await open(page, screen('findings'));
  await expect(page.getByRole('main', { name: /Findings/ })).toContainText(/color-contrast/);
  await expect(page.getByRole('main', { name: /Findings/ })).toContainText(/serious/i);
});

const caseNews = (page: Page) => page.getByRole('navigation', { name: 'Cases' }).getByRole('status');
const caseInUrl = (page: Page) => new URL(page.url()).searchParams.get('case');
/** The open case's title, from the page's heading ("Sample: Mossy: Inbox"). */
const titleNow = async (page: Page) =>
  ((await page.getByRole('heading', { level: 1 }).textContent()) ?? '').replace(/^Sample: Mossy: /, '');
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('opening another case is announced with its place and title', async ({ page }) => {
  await open(page, screen('review'));
  await expect(caseNews(page)).toHaveText('');
  const first = caseInUrl(page);
  const before = await titleNow(page);
  await page.getByRole('button', { name: 'Next case' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => caseInUrl(page)).not.toBe(first);
  await expect.poll(() => titleNow(page)).not.toBe(before);
  await expect(caseNews(page)).toHaveText(new RegExp(`^Case 2 of \\d+: ${escape(await titleNow(page))}$`));
  await page.keyboard.press('k');
  await expect.poll(() => caseInUrl(page)).toBe(first);
  await expect.poll(() => titleNow(page)).toBe(before);
  await expect(caseNews(page)).toHaveText(new RegExp(`^Case 1 of \\d+: ${escape(await titleNow(page))}$`));
});

/** Answers the page's save of the sample's review with what it sent, so the installation's review
    stays as it is for every other check. */
async function keepReview(page: Page): Promise<void> {
  await page.route(/\/api\/v1\/projects\/_sample\/revisions\/[0-9a-f]{32}\/review\.json$/, async (route: Route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    await route.fulfill({ status: 200, json: route.request().postDataJSON(), headers: { etag: '"browser-check"' } });
  });
}

test('a saved decision is announced', async ({ page }) => {
  await keepReview(page);
  await open(page, screen('review'));
  const title = await titleNow(page);
  await page.getByRole('button', { name: 'Approve' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.rv-saved [role="status"]')).toHaveText(new RegExp(`^Approved ${escape(title)}\\.`));
});

test('hover labels: Escape dismisses, the pointer can move onto one, and it stays', async ({ page }) => {
  await open(page, screen('review'));
  const control = page.getByRole('button', { name: 'Next case' });
  const label = page.getByRole('tooltip');
  await control.hover();
  await expect(label).toBeVisible();
  await expect(label).toContainText('Next case');
  // Dismissible without moving the pointer or focus.
  await page.keyboard.press('Escape');
  await expect(label).toBeHidden();
  // Hoverable: from the control across the gap onto the label.
  await page.mouse.move(0, 0);
  await control.hover();
  await expect(label).toBeVisible();
  const box = await label.boundingBox();
  if (!box) throw new Error('No hover label');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  // Persistent: it stays while the pointer is on it.
  await page.waitForTimeout(1500);
  await expect(label).toBeVisible();
  await page.mouse.move(700, 450, { steps: 4 });
  await expect(label).toBeHidden();
  // A keyboard focus shows it at once; Escape hides it and focus stays.
  await control.focus();
  await expect(label).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(label).toBeHidden();
  await expect(control).toBeFocused();
});
