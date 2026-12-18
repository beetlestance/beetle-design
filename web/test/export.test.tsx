// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { reportFileName } from '../src/features/review/export/data.js';
import { parseInline } from '../src/features/review/export/RenderedReport.js';
import { json, mockApi, resetStorage, type Handler } from './helpers.js';
import { revision } from './revision-fixture.js';

const CURRENT = 'f'.repeat(32);
const OLD = 'e'.repeat(32);
const EXPORT = '/api/v1/projects/scarab-app/comment-export';
const session = {
  csrf: 's'.repeat(43),
  expiresAt: '2026-12-14T08:00:00Z',
  access: 'local',
  role: 'owner',
  account: { kind: 'local', name: 'Owner', email: null, provider: null },
};
const empty = { version: 2, product: 'Scarab app', cases: {} };

const item = (id: string, ref: string, caseId: string, revisionId: string, extra: Record<string, unknown> = {}) => ({
  id,
  ref,
  case: caseId,
  shot: `${caseId}-scarab-desktop`,
  revision: { id: revisionId, label: revisionId === CURRENT ? 'abc123' : 'old1' },
  skin: 'Scarab',
  viewport: 'Desktop',
  pin: { x: 720, y: 450 },
  status: 'open',
  by: 'admin',
  text: `Comment on ${caseId}.`,
  removedRevision: false,
  missingCapture: false,
  plainText: false,
  ...extra,
});

const list = {
  project: { id: 'scarab-app', name: 'Scarab app' },
  revision: { id: CURRENT, label: 'abc123' },
  current: [
    item('c-1', 'BD-0000000001', 'home', CURRENT, { status: 'reopened' }),
    item('c-2', 'BD-0000000002', 'checkout-error', CURRENT, { text: 'Ask @maria-k.', plainText: true }),
  ],
  earlier: [item('c-3', 'BD-0000000003', 'upgrade', OLD, { missingCapture: true, by: 'local' })],
  excluded: 4,
  people: { admin: { name: 'Ada Owner', kind: 'owner' }, local: { name: 'Owner', kind: 'local' } },
};
const emptyList = { ...list, current: [], earlier: [], excluded: 2 };

const markdown = [
  '## Design review: Scarab app, revision abc123',
  '',
  '2 comments, open and reopened.',
  'The links open Beetle Design and need access to it.',
  '',
  '### `home`',
  '',
  '- **BD-0000000001** · Reopened · Scarab · Desktop · pin 720, 450 · by Ada Owner · [Open in Beetle Design](http://design.example.com/projects/scarab-app/review?revision=fff&case=home&shot=home-scarab-desktop&comment=c-1)',
  '',
  '  > Comment on home\\.',
  '',
  '### `checkout-error`',
  '',
  '- **BD-0000000002** · Open · Scarab · Desktop · pin 720, 450 · by Ada Owner · [Open in Beetle Design](http://design.example.com/projects/scarab-app/review?revision=fff&case=checkout-error&comment=c-2)',
  '  The capture is missing from revision abc123: the link opens the case without it.',
  '',
  '  > Ask `@maria-k`\\.',
  '',
].join('\n');
const report = {
  markdown,
  comments: 2,
  cases: 2,
  warnings: [
    { tone: 'info', text: 'BD-0000000002: a mention, link or image in the comment is exported as plain text.' },
  ],
};

function open(exportList: unknown = list, post: Handler = () => json(report)) {
  const spy = mockApi({
    'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
    [`GET /api/v1/projects/scarab-app/revisions/${CURRENT}/review.json`]: () => json(empty, 200, { etag: '"v3"' }),
    [`GET ${EXPORT}?revision=${CURRENT}`]: () => json(exportList),
    [`POST ${EXPORT}`]: post,
    'GET /api/v1/session': () => json(session),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: ['/projects/scarab-app/review?case=home'] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return spy;
}

const key = (k: string, target: Element = document.body) => act(() => void fireEvent.keyDown(target, { key: k }));
const posted = (spy: ReturnType<typeof mockApi>) =>
  spy.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => ({
      body: JSON.parse(String(init?.body)) as { revision: string; comments: string[] },
      headers: init?.headers as Record<string, string>,
    }));

async function openFromAllCases() {
  await screen.findByRole('heading', { name: /Scarab app: Home page/ });
  key('l');
  const entry = await screen.findByRole('button', { name: 'Export comments' });
  fireEvent.click(entry);
  const dialog = await screen.findByRole('dialog', { name: 'Export comments' });
  return { entry, dialog };
}

beforeEach(resetStorage);

describe('Export comments', () => {
  it('opens from All cases with the comments made on the revision on screen chosen', async () => {
    const spy = open();
    const { dialog } = await openFromAllCases();
    expect(await within(dialog).findByText('Scarab app · revision abc123')).toBeInTheDocument();
    const boxes = await within(dialog).findAllByRole('checkbox');
    expect(boxes.map((b) => (b as HTMLInputElement).checked)).toEqual([true, true]);
    expect(within(dialog).getByText('Made on abc123, on screen')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Ada Owner')).toHaveLength(2);
    expect(within(dialog).getByText(/their text, author, case and shot names/)).toBeInTheDocument();
    expect(within(dialog).getByText('2 of 2')).toBeInTheDocument();
    expect(within(dialog).getByText('0 of 1')).toBeInTheDocument();
    expect(within(dialog).getByText(/Not included unless you choose them/)).toBeInTheDocument();
    expect(within(dialog).getByText('4 fixed or resolved comments are never exported.')).toBeInTheDocument();
    const pre = await within(dialog).findByLabelText('Markdown report');
    expect(pre.textContent).toBe(markdown);
    expect(
      within(dialog).getByText(/: a mention, link or image in the comment is exported as plain text\./),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('2 comments in 2 cases')).toBeInTheDocument();
    const [sent] = posted(spy);
    expect(sent?.body).toEqual({ revision: CURRENT, comments: ['c-1', 'c-2'] });
    expect(sent?.headers['x-csrf-token']).toBe(session.csrf);
  });

  it('adds earlier comments only when chosen, and toggles all and none', async () => {
    const spy = open();
    const { dialog } = await openFromAllCases();
    await within(dialog).findByLabelText('Markdown report');
    fireEvent.click(within(dialog).getByRole('button', { name: 'From earlier revisions' }));
    expect(within(dialog).getByRole('button', { name: 'From earlier revisions' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(within(dialog).getByText('Capture missing from its revision')).toBeInTheDocument();
    expect(within(dialog).getByText(/revision old1/)).toBeInTheDocument();
    expect(within(dialog).getByText('Owner')).toHaveClass('ex-by');
    const earlier = within(dialog).getAllByRole('checkbox')[2] as HTMLInputElement;
    expect(earlier.checked).toBe(false);
    fireEvent.click(earlier);
    await waitFor(() => expect(posted(spy).at(-1)?.body.comments).toEqual(['c-1', 'c-2', 'c-3']));
    expect(within(dialog).getByText('1 of 1')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Choose none/ }));
    expect(within(dialog).getByText('0 of 2')).toBeInTheDocument();
    await waitFor(() => expect(posted(spy).at(-1)?.body.comments).toEqual(['c-3']));
    fireEvent.click(earlier);
    expect(await within(dialog).findByText('Choose at least one comment to see the report.')).toBeInTheDocument();
    expect(within(dialog).getByText('Nothing to export')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Copy Markdown' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Download .md' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('button', { name: /Choose all 2/ }));
    expect(within(dialog).getByText('2 of 2')).toBeInTheDocument();
  });

  it('shows the same report as a pull request does, from the Markdown itself', async () => {
    open();
    const { dialog } = await openFromAllCases();
    await within(dialog).findByLabelText('Markdown report');
    fireEvent.click(within(dialog).getByRole('button', { name: 'As a pull request shows it' }));
    const shown = within(dialog).getByRole('region', { name: 'Report as a pull request shows it' });
    expect(
      within(shown).getByRole('heading', { name: 'Design review: Scarab app, revision abc123' }),
    ).toBeInTheDocument();
    const links = within(shown).getAllByRole('link', { name: 'Open in Beetle Design' });
    expect(links[0]).toHaveAttribute('href', expect.stringContaining('case=home&shot=home-scarab-desktop&comment=c-1'));
    expect(within(shown).getByText('@maria-k').tagName).toBe('CODE');
    expect(within(shown).getByText('Comment on home.')).toBeInTheDocument();
    expect(within(shown).getByText('Mention, link or image kept as plain text')).toBeInTheDocument();
    expect(within(shown).getByText(/The capture is missing/)).toHaveClass('ex-warn-line');
  });

  it('copies the report and says nothing in the review changed', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    open();
    const { dialog } = await openFromAllCases();
    await within(dialog).findByLabelText('Markdown report');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy Markdown' }));
    expect(
      await within(dialog).findByText(
        'Copied 2 comments. Paste them into the pull request or issue. Nothing in the review changed.',
      ),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(markdown);
    expect(within(dialog).getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('offers the file when the clipboard is refused, and downloads it', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:report');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    open();
    const { dialog } = await openFromAllCases();
    await within(dialog).findByLabelText('Markdown report');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy Markdown' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Could not copy: the browser did not allow access to the clipboard.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Download .md' }));
    expect(click).toHaveBeenCalledOnce();
    expect(await (createObjectURL.mock.calls[0]?.[0] as Blob).text()).toBe(markdown);
    expect((createObjectURL.mock.calls[0]?.[0] as Blob).type).toBe('text/markdown');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:report');
    expect(
      within(dialog).getByText('Downloaded scarab-app-abc123-comments.md. Nothing in the review changed.'),
    ).toBeInTheDocument();
  });

  it('says when there is nothing to export', async () => {
    open(emptyList);
    const { dialog } = await openFromAllCases();
    expect(await within(dialog).findByText('No open or reopened comments')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Nothing in Scarab app is waiting for a fix, so there is nothing to export.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Nothing to preview.')).toBeInTheDocument();
    expect(within(dialog).getByText('2 fixed or resolved comments are never exported.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Copy Markdown' })).toBeDisabled();
  });

  it('says when the report cannot be made', async () => {
    open(list, () =>
      json(
        {
          error: 'comments_not_exportable',
          message: 'Only open and reopened comments of this project can be exported; this one is not: c-2.',
        },
        400,
      ),
    );
    const { dialog } = await openFromAllCases();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('this one is not: c-2.');
    expect(within(dialog).getByRole('button', { name: 'Copy Markdown' })).toBeDisabled();
  });

  it('opens with e, not while typing, and Escape gives focus back', async () => {
    open();
    await screen.findByRole('heading', { name: /Scarab app: Home page/ });
    const field = document.createElement('input');
    document.body.append(field);
    key('e', field);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    field.remove();
    key('l');
    const entry = await screen.findByRole('button', { name: 'Export comments' });
    entry.focus();
    key('e');
    const dialog = await screen.findByRole('dialog', { name: 'Export comments' });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus());
    await within(dialog).findByLabelText('Markdown report');
    // The review's own keys are off while the dialog is open.
    key('j', within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(within(dialog).getByRole('button', { name: 'Close' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(entry).toHaveFocus());
  });
});

describe('export helpers', () => {
  it('names the file after the project and the revision label', () => {
    expect(reportFileName('scarab-app', { id: CURRENT, label: 'release 2.0 / rc1' })).toBe(
      'scarab-app-release-2.0-rc1-comments.md',
    );
    expect(reportFileName('scarab-app', { id: CURRENT, label: '///' })).toBe('scarab-app-ffffffff-comments.md');
  });

  it('reads escapes, code spans, bold and links back from the report', () => {
    expect(parseInline('**BD-1** · a\\*b `c\\d` [Open](https://design.example.com/x) [x](javascript:alert)')).toEqual([
      { strong: ['BD-1'] },
      ' · a*b ',
      { code: 'c\\d' },
      ' ',
      { text: 'Open', link: 'https://design.example.com/x' },
      ' [x](javascript:alert)',
    ]);
  });
});
