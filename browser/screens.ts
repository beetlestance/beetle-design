/* The screens and open states every browser check visits. The installation holds the sample
   project under Examples (installed at startup as `_sample`) and one pushed project, so Home shows
   both sections and Add project. The sample also has a second revision (tools/sample/install-next.sh
   restarts the backend with it), so Review and the Matrix
   can compare: revision ids are not known in advance, so each comparing screen picks the
   earlier revision through the interface. */
import { expect, type Page } from '@playwright/test';
import { COMMENT_IDS, COMMENTED_SHOT, withComments } from './comments.js';
import { otherZip, playwrightZip } from './upload-zips.js';

export interface Screen {
  /** File-safe name, used for the baseline and the report. */
  name: string;
  path: string;
  /** Runs before the page opens, such as answering its reads with synthetic data. */
  prepare?: (page: Page) => Promise<void>;
  /** Waits until the screen is drawn; then opens the state the check is about. */
  ready: (page: Page) => Promise<void>;
}

const review = '/projects/_sample/review';

/** Every image on the page has loaded (thumbnails are lazy; only those in view are in the DOM). */
export async function imagesLoaded(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    Array.from(document.images).every((image) => image.complete && image.naturalWidth > 0),
  );
}

/** Fonts are loaded and nothing is still arriving, so a screenshot is the settled screen. */
export async function settled(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await imagesLoaded(page);
}

async function home(page: Page) {
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Examples' }).getByRole('link', { name: 'Sample: Mossy' }),
  ).toBeVisible();
}

async function reviewCase(page: Page) {
  await expect(page.getByRole('main', { name: 'Screenshot' }).locator('img').first()).toBeVisible();
}

/** The inbox in the light skin changed between the sample's two revisions. */
const changedShot = `${review}?case=inbox&shot=inbox-light-desktop`;

async function openPicker(page: Page) {
  await reviewCase(page);
  await page.getByRole('button', { name: 'Compare with an earlier revision' }).click();
  await expect(page.getByRole('menu', { name: 'Compare with' })).toBeVisible();
}

/** Review comparing with the earlier revision of the sample. */
async function comparing(page: Page) {
  await openPicker(page);
  await page.getByRole('menuitemradio').first().click();
  await expect(page.locator('.cmp-status')).toContainText(/changed/i);
}

/** Picks a .zip in Add project's Upload screenshots; a fixed revision keeps the screenshot stable. */
async function pickUpload(page: Page, name: string, buffer: Buffer) {
  await home(page);
  await page.getByRole('button', { name: 'Add project' }).click();
  const add = page.getByRole('dialog', { name: 'Add project' });
  await add.getByLabel('Screenshots .zip file').setInputFiles({ name, mimeType: 'application/zip', buffer });
}

async function playwrightPicked(page: Page) {
  await pickUpload(page, 'visual-dist.zip', playwrightZip());
  const dialog = page.getByRole('dialog', { name: 'Import Playwright output' });
  await dialog.getByLabel('Revision').fill('browser-check');
  await dialog.getByLabel('Project').focus();
}

/** A fresh installation: the page's reads of the project list keep only Examples (ids starting
    with `_`), so the first-run cards show above them; the installation stays as it is. */
async function onlyExamples(page: Page) {
  await page.route(/\/api\/v1\/projects$/, async (route) => {
    const answer = await route.fetch();
    const body = (await answer.json()) as { projects: { id: string }[] };
    await route.fulfill({ response: answer, json: { projects: body.projects.filter((p) => p.id.startsWith('_')) } });
  });
}

export const SCREENS: Screen[] = [
  { name: 'home', path: '/', ready: home },
  {
    name: 'home-first-run',
    path: '/',
    prepare: onlyExamples,
    ready: async (page) => {
      await expect(
        page.getByRole('heading', { level: 1, name: 'Review every screen before it is built.' }),
      ).toBeVisible();
      await expect(
        page.getByRole('region', { name: 'Examples' }).getByRole('link', { name: 'Sample: Mossy' }),
      ).toBeVisible();
    },
  },
  {
    name: 'home-add-project',
    path: '/',
    ready: async (page) => {
      await home(page);
      await page.getByRole('button', { name: 'Add project' }).click();
      await expect(page.getByRole('dialog', { name: 'Add project' })).toBeVisible();
    },
  },
  {
    name: 'home-remove-project',
    path: '/',
    ready: async (page) => {
      await home(page);
      await page.getByRole('button', { name: 'Remove Release Smoke' }).click();
      await expect(page.getByRole('dialog', { name: 'Remove Release Smoke?' })).toBeVisible();
    },
  },
  { name: 'home-upload-playwright', path: '/', ready: playwrightPicked },
  {
    // Check sends the archive as a kept dry run; nothing is published.
    name: 'home-upload-preview',
    path: '/',
    ready: async (page) => {
      await playwrightPicked(page);
      const dialog = page.getByRole('dialog', { name: 'Import Playwright output' });
      await dialog.getByRole('button', { name: 'Check' }).click();
      await expect(dialog.getByRole('button', { name: 'Import' })).toBeVisible();
      await expect(dialog.getByText('2 cases · 2 shots')).toBeVisible();
    },
  },
  {
    name: 'home-upload-refused',
    path: '/',
    ready: async (page) => {
      await pickUpload(page, 'screens-backup.zip', otherZip());
      const dialog = page.getByRole('dialog', { name: 'Cannot import this archive' });
      await expect(dialog.getByRole('alert')).toContainText('not a Beetle Design bundle or Playwright output');
    },
  },
  { name: 'review', path: `${review}?case=inbox`, ready: reviewCase },
  {
    // A link copied before the sample moved to `_sample`: the page links to the example.
    name: 'review-sample-moved',
    path: '/projects/sample/review?case=inbox',
    ready: async (page) => {
      await expect(page.getByText('Nothing to review')).toBeVisible();
      await expect(page.getByRole('link', { name: 'open it in Examples' })).toBeVisible();
    },
  },
  {
    name: 'review-comments',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: /^Comments/ }).click();
      await expect(page.getByRole('region', { name: /^Comments on/ })).toBeVisible();
    },
  },
  {
    // Synthetic comments (comments.ts): Copy link on each, then the status line after one copy.
    name: 'review-comment-copied',
    path: `${review}?case=inbox&shot=${COMMENTED_SHOT}`,
    prepare: withComments,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: /^Comments/ }).click();
      const panel = page.getByRole('region', { name: /^Comments on/ });
      await panel.getByRole('button', { name: 'Copy link to comment 2' }).click();
      await expect(page.getByText('Link copied.')).toBeVisible();
      // Away from the button, so its hover label is not in the picture.
      await page.mouse.move(1430, 890);
    },
  },
  {
    name: 'review-comment-link',
    path: `${review}?case=inbox&shot=${COMMENTED_SHOT}&comment=${encodeURIComponent(COMMENT_IDS[1])}`,
    prepare: withComments,
    ready: async (page) => {
      await reviewCase(page);
      await expect(page.getByRole('listitem', { name: 'Comment 2, Fixed' })).toBeFocused();
      await expect(page.locator('.pin.is-linked')).toHaveText('2');
    },
  },
  {
    name: 'review-comment-unknown',
    path: `${review}?case=inbox&shot=${COMMENTED_SHOT}&comment=c-removed-long-ago`,
    prepare: withComments,
    ready: async (page) => {
      await reviewCase(page);
      await expect(page.getByText('That comment is not in this review; it may have been removed.')).toBeVisible();
    },
  },
  {
    // A pin placed from the keyboard: c opens the comment box, Place pin puts the point in the
    // middle of the screen, two arrow presses move it. Nothing is sent.
    name: 'review-pin-keyboard',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: 'Comment on this screenshot' }).waitFor();
      await page.keyboard.press('c');
      const form = page.getByRole('form', { name: 'New comment' });
      await form.getByRole('button', { name: 'Place pin' }).click();
      const point = page.getByRole('application', { name: 'Pin point' });
      await expect(point).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowDown');
      await expect(page.locator('.pin-hint b')).toHaveText(/^Pin at \d+, \d+$/);
      // Away from the stage, so no hover label is in the picture.
      await page.mouse.move(1430, 890);
    },
  },
  {
    name: 'review-queue',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: /^Case \d+ \/ \d+/ }).click();
      await expect(page.getByRole('list', { name: 'Cases, in review order' })).toBeVisible();
    },
  },
  {
    name: 'review-guide',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.keyboard.press('?');
      await expect(page.getByRole('dialog', { name: 'Guide' })).toBeVisible();
    },
  },
  {
    name: 'review-help-menu',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: 'Help' }).click();
      await expect(page.getByRole('menu', { name: 'Help' })).toBeVisible();
      // Away from the button, so its hover label is not in the picture.
      await page.mouse.move(1430, 890);
    },
  },
  {
    // Show labels on (kept in this browser): a short name under every icon in the pills and dock.
    name: 'review-labels',
    path: `${review}?case=inbox`,
    prepare: async (page) => {
      await page.addInitScript(() => localStorage.setItem('beetle-design.labels', 'on'));
    },
    ready: async (page) => {
      await reviewCase(page);
      await expect(page.locator('html[data-labels="on"]')).toBeAttached();
    },
  },
  {
    // Keyboard shortcuts, changing Approve's key to t, which Comments has.
    name: 'review-shortcuts-remap',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: 'Help' }).click();
      await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click();
      const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
      await dialog.getByRole('button', { name: 'Change the key for Approve' }).click();
      await page.keyboard.press('t');
      await expect(dialog.getByRole('alert')).toHaveText('t is used by Comments; choose another.');
    },
  },
  {
    name: 'review-unknown-case',
    path: `${review}?case=checkout-empty`,
    ready: async (page) => {
      await expect(page.getByRole('heading', { name: 'No case “checkout-empty” in this revision' })).toBeVisible();
    },
  },
  { name: 'review-compare-picker', path: changedShot, ready: openPicker },
  { name: 'review-compare', path: changedShot, ready: comparing },
  {
    name: 'review-compare-swipe',
    path: changedShot,
    ready: async (page) => {
      await comparing(page);
      await page.getByRole('button', { name: 'Swipe', exact: true }).click();
      await expect(page.getByRole('slider', { name: /^Swipe between/ })).toBeVisible();
    },
  },
  {
    name: 'matrix-changed',
    path: `${review}?view=matrix`,
    ready: async (page) => {
      await expect(page.getByRole('grid', { name: /^Matrix/ })).toBeVisible();
      await page.getByRole('button', { name: /^Changed since/ }).click();
      await expect(page.getByRole('button', { name: /^Changed since/ })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.mx.has-changes')).toBeVisible();
      // Away from the chip, so its hover label is not in the picture.
      await page.mouse.move(1430, 890);
    },
  },
  {
    name: 'matrix',
    path: `${review}?view=matrix`,
    ready: async (page) => {
      await expect(page.getByRole('grid', { name: /^Matrix/ })).toBeVisible();
    },
  },
  {
    name: 'matrix-filters',
    path: `${review}?view=matrix&show=problems&problem=unscanned`,
    ready: async (page) => {
      await expect(page.getByRole('grid', { name: /^Matrix/ })).toBeVisible();
      // The filter panel is open by default at desktop width; Problems only shows its kinds.
      await expect(page.getByRole('region', { name: 'Filters' })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Not scanned/ })).toHaveAttribute('aria-pressed', 'true');
    },
  },
  {
    name: 'matrix-no-match',
    path: `${review}?view=matrix&q=checkout`,
    ready: async (page) => {
      await expect(page.getByText('No cases match these filters.')).toBeVisible();
    },
  },
  {
    name: 'coverage',
    path: `${review}?view=coverage`,
    ready: async (page) => {
      await expect(page.getByRole('main', { name: /Coverage/ })).toBeVisible();
    },
  },
  {
    name: 'findings',
    path: `${review}?view=findings`,
    ready: async (page) => {
      await expect(page.getByRole('main', { name: /Findings/ })).toBeVisible();
    },
  },
  {
    name: 'docs',
    path: '/docs/',
    ready: async (page) => {
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    },
  },
];

/** Screens only axe visits: they have no screenshot baseline yet, which is made in the pinned
    container only. */
export const A11Y_SCREENS: Screen[] = [
  {
    // The smoke stack is a local installation, so the Viewers row says Viewers need network access.
    name: 'installation-viewers-local',
    path: '/installation',
    ready: async (page) => {
      await expect(page.getByRole('heading', { name: 'Installation', level: 1 })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Viewers' })).toContainText('Network only');
    },
  },
  {
    name: 'review-export',
    path: `${review}?case=inbox`,
    ready: async (page) => {
      await reviewCase(page);
      await page.getByRole('button', { name: /^Case \d+ \/ \d+/ }).click();
      await page.getByRole('button', { name: 'Export comments' }).click();
      const dialog = page.getByRole('dialog', { name: 'Export comments' });
      await expect(dialog.getByText(/fixed or resolved comments? (is|are) never exported/)).toBeVisible();
    },
  },
];

/** Opens a screen in its state and waits until it is settled. */
export async function open(page: Page, screen: Screen): Promise<void> {
  await screen.prepare?.(page);
  await page.goto(screen.path);
  await screen.ready(page);
  await settled(page);
}
