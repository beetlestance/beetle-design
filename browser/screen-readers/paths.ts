/* Representative review paths with a real screen reader (viewer accessibility plan, evidence):
   VoiceOver with WebKit on macOS, NVDA with Firefox on Windows, whichever this machine runs.
   Keys go to the page through Playwright; the screen reader only listens, so its own key handling
   (browse mode, VoiceOver commands) is not what these runs test. Checks are lenient: a phrase
   anywhere in what was said, see heard.ts. */
import { expect, type Page } from '@playwright/test';
import { answerWithComments, COMMENT_IDS, COMMENTED_SHOT } from '../comments.js';
import type { Ear, Reader } from './heard.js';
import { TEN_CASES, TEN_CASES_PROJECT } from './ten-cases.js';

const review = (project: string, query: string) => `/projects/${project}/review?${query}`;

/** Opens a page and waits for the screenshot, then moves the screen reader into the page. */
async function openReview(page: Page, reader: Reader, path: string) {
  await page.goto(path);
  await expect(page.getByRole('main', { name: 'Screenshot' }).locator('img').first()).toBeVisible();
  await reader.navigateToWebContent();
}

const caseInUrl = (page: Page) => new URL(page.url()).searchParams.get('case') ?? '';
const titleOf = (id: string) => TEN_CASES.find((c) => c.id === id)?.title ?? `(unknown case ${id})`;

/** The paths, each run with a page and an ear on the screen reader. */
export const PATHS: { title: string; run: (page: Page, ear: Ear) => Promise<void> }[] = [
  {
    title: 'Review: ten cases with the keyboard, each case title heard',
    run: async (page, ear) => {
      await openReview(page, ear.reader, review(TEN_CASES_PROJECT, ''));
      const visited = [caseInUrl(page)];
      const next = page.getByRole('button', { name: 'Next case' });
      await next.focus();
      // The queue decides the order; each press opens the next case, whose title is announced.
      while (visited.length < TEN_CASES.length) {
        const before = caseInUrl(page);
        await ear.act(`next case after ${before}`, () => page.keyboard.press('Enter'));
        await expect.poll(() => caseInUrl(page)).not.toBe(before);
        const now = caseInUrl(page);
        visited.push(now);
        await ear.expectHeard(titleOf(now));
      }
      expect(new Set(visited).size).toBe(TEN_CASES.length);
      await expect(next).toBeDisabled();
    },
  },
  {
    title: 'Review: a comment link opens the comment, and its text is heard',
    run: async (page, ear) => {
      await answerWithComments(page);
      const id = encodeURIComponent(COMMENT_IDS[1]);
      await openReview(page, ear.reader, review('_sample', `case=inbox&shot=${COMMENTED_SHOT}&comment=${id}`));
      const comment = page.getByRole('listitem', { name: 'Comment 2, Fixed' });
      await expect(comment).toBeVisible();
      // The link focuses the comment on load; focus it again now the screen reader is listening.
      await ear.act('focus the linked comment', async () => {
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await comment.focus();
      });
      await ear.expectHeard('Comment 2');
      await ear.expectHeard('check mark is darker than the others');
    },
  },
  {
    title: 'Review: Place pin from the keyboard, and the point is heard',
    run: async (page, ear) => {
      await openReview(page, ear.reader, review(TEN_CASES_PROJECT, 'case=inbox'));
      await page.getByRole('button', { name: 'Comment on this screenshot' }).focus();
      await ear.act('c opens the comment box', () => page.keyboard.press('c'));
      const form = page.getByRole('form', { name: 'New comment' });
      await form.getByRole('button', { name: 'Place pin' }).focus();
      await ear.act('Enter starts placing', () => page.keyboard.press('Enter'));
      await expect(page.getByRole('application', { name: 'Pin point' })).toBeFocused();
      await ear.expectHeard('Pin point');
      await ear.act('the point moves right', () => page.keyboard.press('ArrowRight'));
      await ear.expectHeard(/pin at \d+ \d+/);
      await ear.act('Enter places the pin', () => page.keyboard.press('Enter'));
      await ear.expectHeard(/pinned at \d+ \d+/);
      // Nothing is sent: Escape closes the comment box.
      await page.keyboard.press('Escape');
      await expect(form).toBeHidden();
    },
  },
  {
    title: 'Review: Approve from the keyboard, and the saved decision is heard',
    run: async (page, ear) => {
      await openReview(page, ear.reader, review(TEN_CASES_PROJECT, 'case=search'));
      const approve = page.getByRole('button', { name: 'Approve', exact: true });
      await approve.focus();
      await ear.act('Enter approves', () => page.keyboard.press('Enter'));
      await ear.expectHeard(`Approved ${titleOf('search')}`);
    },
  },
];
