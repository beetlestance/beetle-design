// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { resetStorage, textWithoutLabel } from './helpers.js';
import { buildModel } from '../src/features/review/model.js';
import { manifest, revision, sha, summary } from './revision-fixture.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const REVIEW_URL = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
const noReview = () =>
  new Response(JSON.stringify({ version: 2, product: 'Scarab app', cases: {} }), {
    headers: { 'content-type': 'application/json', etag: '"v0"' },
  });

function serve(given: Record<string, () => Response | Promise<Response>>) {
  const answers = { [REVIEW_URL]: noReview, ...given };
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const answer = answers[String(input)];
    if (!answer) throw new Error(`unexpected fetch ${String(input)}`);
    return answer();
  });
}

const REVISION_URL = '/api/v1/projects/scarab-app/revisions/latest';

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

const key = (k: string) => act(() => void fireEvent.keyDown(document.body, { key: k }));
const search = (router: ReturnType<typeof open>) => new URLSearchParams(router.state.location.search);

beforeEach(resetStorage);

describe('Review', () => {
  it('opens from Home on the first case with problems, under its revision', async () => {
    const review = { approved: 0, changes: 0, openComments: 0 };
    const latest = { id: 'r1', label: 'abc123', createdAt: '2026-12-13T05:00:00Z', summary, review };
    serve({
      '/api/v1/projects': () =>
        json({ projects: [{ id: 'scarab-app', name: 'Scarab app', createdAt: latest.createdAt, latest }] }),
      [REVISION_URL]: () => json(revision),
    });
    const router = open('/');
    fireEvent.click(await screen.findByRole('link', { name: 'Scarab app' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Scarab app: Checkout error' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/scarab-app/review');
    const path = screen.getByRole('navigation', { name: 'Path' });
    expect(within(path).getByText(/abc123/)).toBeInTheDocument();
    expect(within(path).getByRole('link', { name: 'All projects' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Case 1 / 3, all cases' })).toHaveTextContent('1 / 3');
    const comments = screen.getByRole('button', { name: 'Comments' });
    expect(comments).toHaveAttribute('aria-keyshortcuts', 't');
    expect(textWithoutLabel(comments)).toBe('');
    // A scanned shot alone has no caption row: the path and the dock name everything it said.
    expect(screen.queryByText('scanned')).toBeNull();
    expect(screen.queryByText(/^Screenshot · /)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Review' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Matrix' })).toBeEnabled();
    expect(screen.getByRole('tab', { name: 'Coverage' })).toBeEnabled();
  });

  it('moves between cases with j, k and the arrow keys, and keeps the case in the link', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    const router = open('/projects/scarab-app/review');
    await screen.findByRole('heading', { name: 'Scarab app: Checkout error' });
    key('j');
    expect(await screen.findByText('No screenshot for this case')).toBeInTheDocument();
    expect(screen.getByText('Expected: Scarab Desktop, Darkroom Desktop')).toBeInTheDocument();
    expect(search(router).get('case')).toBe('upgrade');
    key('ArrowRight');
    expect(await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Desktop' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Board Home / Default, Desktop' })).toHaveAttribute(
      'src',
      `/api/v1/blobs/${sha('e')}`,
    );
    expect(screen.getByRole('button', { name: 'Next case' })).toBeDisabled();
    key('k');
    key('ArrowLeft');
    expect(await screen.findByRole('heading', { name: 'Scarab app: Checkout error' })).toBeInTheDocument();
  });

  it('shows the thumbnail until the full image loads, and names an image that fails', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    open('/projects/scarab-app/review?case=home');
    const full = await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Desktop' });
    const box = full.parentElement as HTMLElement;
    expect(box.querySelector('img.shot-thumb')).toHaveAttribute('src', `/api/v1/blobs/${sha('1')}`);
    fireEvent.load(full);
    expect(box.querySelector('img.shot-thumb')).toBeNull();
    fireEvent.error(screen.getByRole('img', { name: 'Board Home / Default, Desktop' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The image could not be loaded');
    expect(screen.getByRole('alert')).toHaveTextContent('boards/home.png');
  });

  it('switches skin and viewport from the dock and with s, and a reload opens the same shot', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    const router = open('/projects/scarab-app/review?case=home');
    await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Desktop' });
    const viewports = screen.getByRole('group', { name: 'Viewport (v)' });
    fireEvent.click(within(viewports).getByRole('button', { name: 'Phone' }));
    expect(await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Phone' })).toBeInTheDocument();
    expect(search(router).get('shot')).toBe('home-scarab-phone');
    // No Darkroom shot at Phone: that skin cannot be picked here.
    expect(
      within(screen.getByRole('group', { name: 'Skin (s)' })).getByRole('button', { name: 'Darkroom' }),
    ).toBeDisabled();
    // No board at Phone either: the comparison says why and shows the shot alone.
    expect(screen.getByRole('button', { name: 'With board' })).toBeDisabled();
    fireEvent.click(within(viewports).getByRole('button', { name: 'Desktop' }));
    key('s');
    expect(await screen.findByRole('img', { name: 'Screenshot of Home page: Darkroom, Desktop' })).toBeInTheDocument();
    const link = `${router.state.location.pathname}${router.state.location.search}`;
    cleanup();
    open(link);
    expect(await screen.findByRole('img', { name: 'Screenshot of Home page: Darkroom, Desktop' })).toBeInTheDocument();
  });

  it('opens All cases with l, problems first, and picks a case from the list by keyboard', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    const router = open('/projects/scarab-app/review');
    await screen.findByRole('heading', { name: 'Scarab app: Checkout error' });
    key('l');
    const list = await screen.findByRole('list', { name: 'Cases, in review order' });
    expect(screen.getByText('0 approved · 0 changes · 0 open comments')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close All cases' })).toBeInTheDocument();
    const items = within(list).getAllByRole('button');
    expect(items.map((b) => b.querySelector('.qi-id')?.textContent)).toEqual(['checkout-error', 'upgrade', 'home']);
    expect(items[0]).toHaveFocus();
    expect(items[0]).toHaveAttribute('aria-current', 'true');
    fireEvent.keyDown(items[0] as HTMLElement, { key: 'End' });
    expect(items[2]).toHaveFocus();
    fireEvent.click(items[2] as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Scarab app: Home page' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Cases, in review order' })).not.toBeInTheDocument();
    expect(search(router).get('case')).toBe('home');
  });

  it('lists every problem of a case in its details', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    open('/projects/scarab-app/review?case=upgrade');
    await screen.findByRole('heading', { name: 'Scarab app: Upgrade' });
    key('i');
    const details = screen.getByRole('region', { name: 'Upgrade' });
    expect(details).toHaveTextContent('Banner overlaps');
    expect(details).toHaveTextContent('Known issue');
    expect(details).toHaveTextContent('Missing Darkroom Desktop');
    key('Escape');
    expect(screen.queryByRole('region', { name: 'Upgrade' })).not.toBeInTheDocument();
  });

  it('shows the case in the path as its review mark, id and one problem dot, with the problems read out', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    open('/projects/scarab-app/review?case=upgrade');
    await screen.findByRole('heading', { name: 'Scarab app: Upgrade' });
    const path = screen.getByRole('navigation', { name: 'Path' });
    const crumb = within(path).getByRole('button', { name: 'upgrade, not reviewed, 3 problems' });
    expect(crumb).toHaveTextContent(/^upgrade/);
    expect(crumb).toHaveAttribute('aria-keyshortcuts', 'i');
    expect(crumb).toHaveAttribute(
      'data-tip',
      'Case details (i): Known issue · Missing Scarab Desktop · Missing Darkroom Desktop',
    );
    expect(crumb.querySelectorAll('.crumb-prob')).toHaveLength(1);
    expect(crumb.querySelector('.crumb-mark')).toHaveClass('is-none');
    fireEvent.click(crumb);
    expect(screen.getByRole('region', { name: 'Upgrade' })).toBeInTheDocument();
    expect(crumb).toHaveAttribute('aria-expanded', 'true');
  });

  it('remembers the surround the reviewer chose', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('img', { name: /Scarab, Desktop/ });
    fireEvent.click(screen.getByRole('button', { name: 'Light surround (g)' }));
    expect(screen.getByRole('button', { name: 'Light surround (g)' })).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(localStorage.getItem('beetle-design.review.view') ?? '{}')).toMatchObject({ surround: 'light' });
    key('g');
    expect(screen.getByRole('button', { name: 'Dark surround (g)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says so when the link names a case the revision does not have', async () => {
    serve({ [REVISION_URL]: () => json(revision) });
    const router = open('/projects/scarab-app/review?case=gone');
    expect(await screen.findByRole('heading', { level: 2, name: 'No case “gone” in this revision' })).toBeVisible();
    expect(screen.getByText(/The link may come from another revision\. This is Scarab app, revision /)).toBeVisible();
    // The loop and the dock stay in place, dimmed and inert.
    expect(document.querySelector('.rv-loop.is-idle')).toHaveAttribute('inert');
    expect(document.querySelector('.rv-dock-zone.is-idle')).toHaveAttribute('inert');
    fireEvent.click(screen.getByRole('button', { name: 'Open all cases' }));
    expect(await screen.findByRole('heading', { name: 'Scarab app: Checkout error' })).toBeInTheDocument();
    expect(search(router).get('case')).toBe('checkout-error');
    expect(screen.getByRole('button', { name: /all cases$/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('says there is nothing to review for an unknown project or revision', async () => {
    serve({
      [REVISION_URL]: () => json({ error: 'revision_not_found', message: 'No such project or revision.' }, 404),
    });
    open('/projects/scarab-app/review');
    expect(await screen.findByText('Nothing to review')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says the installation is not answering, and Retry recovers', async () => {
    let calls = 0;
    serve({
      [REVISION_URL]: () => (calls++ === 0 ? Promise.reject(new TypeError('Failed to fetch')) : json(revision)),
    });
    open('/projects/scarab-app/review');
    expect(await screen.findByRole('alert')).toHaveTextContent('Beetle Design is not answering');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Scarab app: Checkout error' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never shows a manifest that breaks the contract', async () => {
    serve({ [REVISION_URL]: () => json({ ...revision, manifest: { version: 2 } }) });
    open('/projects/scarab-app/review');
    expect(await screen.findByRole('alert')).toHaveTextContent('unexpected manifest');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('review model', () => {
  it('counts a missing shot per skin and viewport, as the summary does', () => {
    const model = buildModel(revision as never, manifest as never);
    expect(model.problemsOf('home').missing).toEqual([]);
    expect(model.problemsOf('upgrade').missing).toEqual([
      { skin: 'scarab', viewport: 'desktop' },
      { skin: 'darkroom', viewport: 'desktop' },
    ]);
    expect(model.problemsOf('checkout-error').findings).toHaveLength(1);
    expect(model.board('home', 'phone')).toBeUndefined();
  });
});
