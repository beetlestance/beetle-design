/* Verification of the viewer accessibility plan, size and motion: 24 × 24 CSS px targets (WCAG
   2.5.8, with its spacing exception), 200% zoom (a 640 × 400 window, as 1280 × 800 at 200%) and
   reflow at 320 CSS px (1.4.4, 1.4.10: no sideways scrolling, nothing cut off or covered), reduced
   motion, and text field boundaries (1.4.11; axe covers text contrast, verify-focus the focus
   indicator). Defects found and not yet fixed are listed in KNOWN with the reason, and expected to
   fail: when one is fixed its check passes, Playwright reports it, and it leaves the list. */
import { expect, test } from '@playwright/test';
import { A11Y_SCREENS, open, SCREENS, type Screen } from '../screens.js';
import { inspect, installInspector } from './inspect.js';

const screen = (name: string): Screen => {
  const found = [...SCREENS, ...A11Y_SCREENS].find((s) => s.name === name);
  if (!found) throw new Error(`No screen ${name}`);
  return found;
};

/** The viewer's screens and open states, without the docs site (its own product, axe-checked). */
const VIEWER = [...SCREENS, ...A11Y_SCREENS].map((s) => s.name).filter((name) => name !== 'docs');

/** Screens checked at 200% zoom and at 320 px: one of each kind of screen and layer. */
const NARROW = [
  'home',
  'home-add-project',
  'review',
  'review-comments',
  'review-queue',
  'review-help-menu',
  'matrix',
  'coverage',
  'findings',
  'installation-viewers-local',
  'review-export',
];

const REVIEW_NARROW =
  'Review and Matrix have no narrow layout yet: below 760 px the Review, Matrix and Help controls are hidden, the dock is wider than the window, and panels cover the review loop (docs/plans/active/viewer-accessibility.md)';
const KNOWN: Record<string, string> = {
  '640 review': REVIEW_NARROW,
  '640 review-comments': REVIEW_NARROW,
  '640 review-queue': REVIEW_NARROW,
  '640 review-help-menu': REVIEW_NARROW,
  '640 matrix': REVIEW_NARROW,
  '640 review-export': 'Export comments at 640 × 400: its footer buttons cover the format choices',
  '320 home': 'Home at 320 px: the theme switch is cut off at the side',
  '320 review': REVIEW_NARROW,
  '320 review-comments': REVIEW_NARROW,
  '320 review-queue': REVIEW_NARROW,
  '320 review-help-menu': REVIEW_NARROW,
  '320 matrix': REVIEW_NARROW,
  '320 review-export': 'Export comments at 640 × 400 and below: its footer buttons cover the format choices',
};

test.beforeEach(async ({ page }) => installInspector(page));

for (const name of VIEWER) {
  test(`targets are 24 × 24 px or spaced as WCAG 2.5.8 allows: ${name}`, async ({ page }) => {
    await open(page, screen(name));
    expect(await inspect(page, 'smallTargets')).toEqual([]);
  });
}

// Each screen opens in its state at the desktop size, then the window narrows, as when a reviewer
// zooms in with it open.
for (const [width, height] of [
  [640, 400],
  [320, 256],
] as const) {
  test.describe(`${width} × ${height}`, () => {
    for (const name of NARROW) {
      test(`nothing scrolls sideways, is cut off or covered: ${name}`, async ({ page }) => {
        const known = KNOWN[`${width} ${name}`];
        test.fail(known !== undefined, known);
        await open(page, screen(name));
        await page.setViewportSize({ width, height });
        await expect.poll(() => inspect(page, 'unreachable'), { timeout: 3000 }).toEqual([]);
      });
    }
  });
}

test.describe('reduced motion', () => {
  for (const name of ['review', 'review-comment-link', 'review-compare-swipe', 'matrix', 'home-add-project']) {
    test(`nothing moves when reduced motion is asked for: ${name}`, async ({ page }) => {
      await open(page, screen(name));
      expect(await inspect(page, 'moving')).toEqual([]);
    });
  }

  test.describe('without the preference', () => {
    test.use({ reducedMotion: 'no-preference' });
    test('the linked pin pulses once, so the check above can see motion', async ({ page }) => {
      await open(page, screen('review-comment-link'));
      expect(await inspect(page, 'moving')).not.toEqual([]);
    });
  });
});

const FAINT_FIELDS =
  'Text fields are drawn with the neutral ring (--ring-strong, about 1.2:1); a stronger boundary changes the approved chrome, so it waits for a design decision (docs/plans/active/viewer-accessibility.md)';

for (const scheme of ['dark', 'light'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });
    for (const name of ['home-upload-playwright', 'review-pin-keyboard', 'matrix-filters']) {
      test(`text fields have a boundary of 3:1: ${name}`, async ({ page }) => {
        test.fail(true, FAINT_FIELDS);
        await open(page, screen(name));
        expect(await inspect(page, 'faintFields')).toEqual([]);
      });
    }
  });
}
