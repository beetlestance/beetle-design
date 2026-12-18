// @vitest-environment jsdom
/* Review comparing two revisions: the picker in the path, each capture state with its status
   line, the dock's modes, changed regions, and the states that cannot compare. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { json, resetStorage, textWithoutLabel } from './helpers.js';
import { revision } from './revision-fixture.js';
import {
  AFTER,
  API,
  BEFORE,
  beforeRevision,
  compareUrl,
  comparison,
  LIST_URL,
  oneRevision,
  OTHER,
  regions,
  REGIONS_URL,
  twoRevisions,
} from './compare-fixture.js';

type Answer = () => Response | Promise<Response>;

const noReview = () =>
  new Response(JSON.stringify({ version: 2, product: 'Scarab app', cases: {} }), {
    headers: { 'content-type': 'application/json', etag: '"v0"' },
  });

function serve(given: Record<string, Answer | Answer[]>) {
  const answers: Record<string, Answer | Answer[]> = {
    [`${API}/revisions/latest`]: () => json(revision),
    [`${API}/revisions/${AFTER}`]: () => json(revision),
    [`${API}/revisions/${AFTER}/review.json`]: noReview,
    [LIST_URL]: () => json(twoRevisions),
    [compareUrl()]: () => json(comparison),
    [REGIONS_URL]: () => json(regions()),
    ...given,
  };
  const calls = new Map<string, number>();
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    const answer = answers[url];
    if (!answer) throw new TypeError(`Failed to fetch ${url}`);
    const n = calls.get(url) ?? 0;
    calls.set(url, n + 1);
    return Array.isArray(answer) ? (answer[Math.min(n, answer.length - 1)] as Answer)() : answer();
  });
}

function open(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const search = (router: ReturnType<typeof open>) => new URLSearchParams(router.state.location.search);
const status = async () => {
  await waitFor(() => expect(document.querySelector('.cmp-status')).not.toBeNull());
  return document.querySelector('.cmp-status') as HTMLElement;
};
const comparing = (rest = '') => `/projects/scarab-app/review?case=home&before=${BEFORE}${rest}`;
const key = (k: string) => act(() => void fireEvent.keyDown(document.body, { key: k }));

beforeEach(resetStorage);

describe('Compare with, in the path', () => {
  it('lists earlier revisions newest first; picking one compares and keeps After in the link', async () => {
    serve({});
    const router = open('/projects/scarab-app/review?case=home');
    const button = await screen.findByRole('button', { name: 'Compare with an earlier revision' });
    // Off, the picker is the history icon alone; its name and hover label say what it does.
    expect(textWithoutLabel(button)).toBe('');
    expect(button).toHaveClass('is-icon');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    const menu = await screen.findByRole('menu', { name: 'Compare with' });
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent(/abc122.*previous/);
    expect(items[0]).toHaveFocus();
    expect(within(menu).queryByRole('menuitem', { name: 'Stop comparing' })).toBeNull();
    fireEvent.click(items[0] as HTMLElement);
    await waitFor(() => expect(search(router).get('before')).toBe(BEFORE));
    expect(search(router).get('revision')).toBe(AFTER);
    expect(await screen.findByRole('button', { name: 'vs abc122: comparing, change or stop' })).toHaveTextContent(
      'vs abc122',
    );
    // The revision under review stays in the path.
    expect(within(screen.getByRole('navigation', { name: 'Path' })).getByText(/abc123/)).toBeInTheDocument();
  });

  it('opens with ↓, moves with Home and End, and Escape returns to the button; Stop comparing ends it', async () => {
    serve({});
    const router = open(comparing());
    const button = await screen.findByRole('button', { name: 'vs abc122: comparing, change or stop' });
    act(() => void fireEvent.keyDown(button, { key: 'ArrowDown' }));
    const menu = await screen.findByRole('menu', { name: 'Compare with' });
    const radio = within(menu).getByRole('menuitemradio');
    expect(radio).toHaveAttribute('aria-checked', 'true');
    expect(radio).toHaveFocus();
    act(() => void fireEvent.keyDown(radio, { key: 'End' }));
    expect(within(menu).getByRole('menuitem', { name: 'Stop comparing' })).toHaveFocus();
    // A single-key shortcut does not reach the screen while the menu is open.
    act(() => void fireEvent.keyDown(document.activeElement as Element, { key: 'j' }));
    expect(search(router).get('case')).toBe('home');
    act(() => void fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Stop comparing' }));
    await waitFor(() => expect(search(router).get('before')).toBeNull());
    expect(screen.queryByText(/^Before · /)).toBeNull();
  });

  it('is off with the reason when the project has one revision', async () => {
    serve({ [LIST_URL]: () => json(oneRevision) });
    open('/projects/scarab-app/review?case=home');
    const button = await screen.findByRole('button', { name: 'Only revision: push another bundle to compare' });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Only revision');
  });
});

describe('Review comparing', () => {
  it('shows a changed capture Before | After with its regions; a region number opens Swipe at 1:1', async () => {
    serve({});
    const router = open(comparing());
    const line = await status();
    expect(line).toHaveTextContent('changed');
    expect(await within(line).findByText('2 regions')).toBeInTheDocument();
    // Each fact once: the path names Before, so no "since"; Beside puts each size on its panel.
    expect(line).not.toHaveTextContent('since');
    expect(line).not.toHaveTextContent('→');
    expect(screen.getByText('Before · abc122')).toBeInTheDocument();
    expect(screen.getByText('After · abc123')).toBeInTheDocument();
    expect(screen.getByText('1440 × 1000')).toBeInTheDocument();
    expect(screen.getByText('1440 × 900')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Before, abc122: / })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^After, abc123: / })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Region 2: open it in Swipe at 1:1' }));
    await waitFor(() => expect(search(router).get('mode')).toBe('swipe'));
    expect(screen.getByRole('slider', { name: /^Swipe between/ })).toBeInTheDocument();
  });

  it.each([
    [{ mostDiffers: true }, 'most of the image differs', 0],
    [{ visible: false, regions: [], onlyBefore: [] }, 'no visible difference', 0],
    [
      {
        outcome: 'refused',
        visible: null,
        mostDiffers: null,
        regions: [],
        onlyBefore: [],
        reason: { code: 'too_large', message: 'The image is too large to compare.' },
      },
      'Its regions were not found: The image is too large to compare.',
      0,
    ],
  ])('says what the regions answer means: %o', async (over, text, outlines) => {
    serve({ [REGIONS_URL]: () => json(regions(over)) });
    open(comparing());
    expect(await within(await status()).findByText(text)).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Region \d/ })).toHaveLength(outlines);
  });

  it('asks for regions again after Retry-After when the installation is busy', async () => {
    const busy = () => json({ error: 'regions_busy', message: 'Busy.' }, 503, { 'retry-after': '0' });
    const fetch = serve({ [REGIONS_URL]: [busy, () => json(regions())] });
    open(comparing());
    expect(await within(await status()).findByText('2 regions')).toBeInTheDocument();
    expect(fetch.mock.calls.filter(([url]) => String(url) === REGIONS_URL)).toHaveLength(2);
  });

  it('says why there is no Before for an added capture; Swipe and Diff are off with the reason', async () => {
    serve({});
    open(comparing('&shot=home-scarab-phone'));
    const line = await status();
    expect(line).toHaveTextContent(/^added/i);
    expect(line).toHaveTextContent(/^added\s*no Before capture$/i);
    expect(screen.getByText('No capture')).toBeInTheDocument();
    expect(screen.getByText('Nothing to compare the After with.')).toBeInTheDocument();
    const swipe = screen.getByRole('button', { name: 'Swipe' });
    expect(swipe).toBeDisabled();
    expect(swipe.dataset.tip).toMatch(/needs both captures: there is no Before in abc122/);
  });

  it('shows an unchanged capture as unchanged, Before drawn from After', async () => {
    serve({});
    open(comparing('&shot=home-darkroom-desktop'));
    expect(await status()).toHaveTextContent(/^unchanged$/i);
  });

  it('lets the reviewer pick the Before capture of a slot that cannot be paired', async () => {
    serve({});
    open(`/projects/scarab-app/review?case=checkout-error&before=${BEFORE}`);
    const line = await status();
    expect(line).toHaveTextContent('2 captures in Before, 1 in After');
    const pick = within(line).getByRole('group', { name: 'Which Before capture' });
    const second = within(pick).getByRole('button', { name: 'Capture 2' });
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Swipe' })).toBeDisabled();
  });

  it('shows a removed capture alone; comments and decisions are off; it opens on Before by id', async () => {
    serve({ [`${API}/revisions/${BEFORE}`]: () => json(beforeRevision) });
    open(`/projects/scarab-app/review?case=upgrade&before=${BEFORE}&removed=upgrade-scarab-desktop`);
    const line = await status();
    expect(line).toHaveTextContent(/^removed\s*no After capture$/i);
    expect(screen.getByText('After · abc123')).toBeInTheDocument();
    expect(screen.getByText('No capture')).toBeInTheDocument();
    const approve = screen.getByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    expect(approve.dataset.tip).toMatch(/comments and decisions belong to the revision under review/);
    const link = screen.getByRole('link', { name: 'Open previous capture' });
    const target = new URLSearchParams(link.getAttribute('href')?.split('?')[1]);
    expect(target.get('revision')).toBe(BEFORE);
    expect(target.get('shot')).toBe('upgrade-scarab-desktop');
    expect(target.get('before')).toBeNull();
  });

  it('keeps the mode in the link; b moves to the next mode that can show the capture', async () => {
    serve({});
    const router = open(comparing());
    await status();
    fireEvent.click(screen.getByRole('button', { name: 'Diff' }));
    await waitFor(() => expect(search(router).get('mode')).toBe('diff'));
    expect(await screen.findByText(/Drawing the difference|No pixel differs|could not be drawn/)).toBeInTheDocument();
    // No caption row; the sizes are on the status line, the rows only Before has on the image.
    expect(await status()).toHaveTextContent('1440 × 1000 → 1440 × 900');
    expect(screen.queryByText(/^Diff · /)).toBeNull();
    expect(screen.getByText('Only in Before: rows 900–1000')).toBeInTheDocument();
    key('b');
    await waitFor(() => expect(search(router).get('mode')).toBe('skins'));
    key('b');
    await waitFor(() => expect(search(router).get('mode')).toBeNull());
    expect(search(router).get('before')).toBe(BEFORE);
  });

  it('moves the Swipe handle with arrow keys, Home and End, without leaving the case', async () => {
    serve({});
    const router = open(comparing('&mode=swipe'));
    const handle = await screen.findByRole('slider', { name: /^Swipe between/ });
    expect(handle).toHaveAttribute('aria-valuenow', '50');
    expect(handle).toHaveAttribute('aria-valuetext', '50%: Before · abc122 to the left, After · abc123 to the right');
    act(() => void fireEvent.keyDown(handle, { key: 'ArrowRight' }));
    expect(handle).toHaveAttribute('aria-valuenow', '55');
    act(() => void fireEvent.keyDown(handle, { key: 'Home' }));
    expect(handle).toHaveAttribute('aria-valuenow', '0');
    act(() => void fireEvent.keyDown(handle, { key: 'End' }));
    expect(handle).toHaveAttribute('aria-valuenow', '100');
    expect(search(router).get('case')).toBe('home');
  });
});

describe('Comparing that cannot compare', () => {
  it('says the link names no revision of this project, with the previous revision as the way on', async () => {
    serve({
      [compareUrl(OTHER)]: () => json({ error: 'revision_in_other_project', message: 'Not this project.' }, 404),
    });
    const router = open(`/projects/scarab-app/review?case=home&before=${OTHER}`);
    expect(
      await screen.findByRole('heading', { name: 'This link names a revision that is not here' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^vs dddddddd/ })).toHaveClass('is-bad');
    fireEvent.click(screen.getByRole('button', { name: 'Compare with abc122, the previous revision' }));
    await waitFor(() => expect(search(router).get('before')).toBe(BEFORE));
    expect(await status()).toHaveTextContent('changed');
  });

  it('treats a Before that is no revision id as not here without asking', async () => {
    const fetch = serve({});
    open('/projects/scarab-app/review?case=home&before=nonsense');
    expect(
      await screen.findByRole('heading', { name: 'This link names a revision that is not here' }),
    ).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/compare?'))).toBe(false);
  });

  it('offers Retry when the comparison fails, and shows it once it answers', async () => {
    const down = () => json({ error: 'internal', message: 'Something failed.' }, 500);
    serve({ [compareUrl()]: [down, down, () => json(comparison)] });
    open(comparing());
    expect(
      await screen.findByRole('heading', { name: 'The comparison could not be loaded' }, { timeout: 3000 }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await status()).toHaveTextContent('changed');
  });

  it('says Before is the revision under review when both are the same', async () => {
    serve({});
    const router = open(`/projects/scarab-app/review?case=home&before=${AFTER}`);
    expect(await screen.findByRole('heading', { name: 'Before is the revision under review' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop comparing' }));
    await waitFor(() => expect(search(router).get('before')).toBeNull());
  });
});

describe('The dock without comparing', () => {
  it('offers Swipe and Diff against the board, off with the reason where there is none', async () => {
    serve({});
    open('/projects/scarab-app/review?case=home');
    const swipe = await screen.findByRole('button', { name: 'Swipe' });
    expect(swipe).toBeEnabled();
    expect(swipe.dataset.tip).toMatch(/the board on the left of the handle/);
    fireEvent.click(swipe);
    expect(await screen.findByRole('slider', { name: /^Swipe between/ })).toBeInTheDocument();
  });

  it('turns Swipe and Diff off with the reason for a shot without a board', async () => {
    serve({});
    open('/projects/scarab-app/review?case=home&shot=home-scarab-phone');
    const off = await screen.findByRole('button', { name: 'Swipe' });
    expect(off).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Diff' })).toBeDisabled();
    expect(off.dataset.tip).toBe('Swipe: no board for this viewport');
  });
});
