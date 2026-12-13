// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { json, mockApi, type Handler } from './helpers.js';
import { revision, sha } from './revision-fixture.js';

const REVISION = 'GET /api/v1/projects/scarab-app/revisions/latest';
const REVIEW_PATH = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
const session = { csrf: 's'.repeat(43), expiresAt: '2026-12-14T08:00:00Z', access: 'local' };

const fixed = {
  id: 'c-home',
  at: '2026-12-13T03:00:00Z',
  by: 'admin',
  revision: 'old1',
  shot: 'home-scarab-desktop',
  sha256: sha('9'),
  pin: { x: 720, y: 450 },
  text: 'Title is cut off.',
  status: 'fixed',
  resolution: { revision: 'abc123', note: 'Title wraps now.', at: '2026-12-13T04:30:00Z', by: 'token:push' },
};
const changedOpen = {
  id: 'c-checkout',
  at: '2026-12-13T03:00:00Z',
  by: 'admin',
  revision: 'old1',
  shot: 'checkout-error-scarab-desktop',
  sha256: sha('8'),
  text: 'Error text is too faint.',
  status: 'open',
};
const removed = { ...changedOpen, id: 'c-upgrade', shot: 'upgrade-gone', text: 'Banner overlaps the menu.' };

const stored = {
  version: 1,
  product: 'Scarab app',
  cases: {
    'checkout-error': {
      decision: 'approved',
      decidedAt: '2026-12-13T04:00:00Z',
      decidedBy: 'admin',
      comments: [changedOpen],
    },
    home: { comments: [fixed] },
    upgrade: { decision: 'changes', decidedAt: '2026-12-13T04:00:00Z', decidedBy: 'admin', comments: [removed] },
  },
};
const empty = { version: 1, product: 'Scarab app', cases: {} };

const tagged =
  (body: unknown, version: number): Handler =>
  () =>
    json(body, 200, { etag: `"v${version}"` });

type Sent = { cases: Record<string, { decision?: string; comments: Record<string, unknown>[] }> };

/** The PUT bodies and headers sent so far. */
function puts(spy: ReturnType<typeof mockApi>) {
  return spy.mock.calls
    .filter(([, init]) => init?.method === 'PUT')
    .map(([, init]) => ({
      body: JSON.parse(String(init?.body)) as Sent,
      headers: init?.headers as Record<string, string>,
    }));
}

function open(path: string, review: Handler | Handler[], put?: Handler | Handler[]) {
  const spy = mockApi({
    [REVISION]: () => json(revision),
    [`GET ${REVIEW_PATH}`]: review,
    'GET /api/v1/session': () => json(session),
    ...(put ? { [`PUT ${REVIEW_PATH}`]: put } : {}),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return spy;
}

const key = (k: string) => act(() => void fireEvent.keyDown(document.body, { key: k }));
const saved = () => screen.findByText(/saved|resolved|Approved|requested/, { selector: '[role="status"]' });

beforeEach(() => localStorage.clear());

describe('Review comments', () => {
  it('orders the queue by comment state and marks each case', async () => {
    open('/projects/scarab-app/review', tagged(stored, 3));
    expect(await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' })).toBeInTheDocument();
    key('l');
    const list = await screen.findByRole('list', { name: 'Cases, in review order' });
    const items = within(list).getAllByRole('button');
    expect(items.map((b) => b.querySelector('.qi-id')?.textContent)).toEqual(['home', 'checkout-error', 'upgrade']);
    expect(within(list).getByText('Fixed, waiting for you')).toBeInTheDocument();
    expect(within(list).getByText('Changed since comment')).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('1 fixed');
    expect(items[1]).toHaveTextContent('approved');
    expect(items[2]).toHaveTextContent('changes requested');
  });

  it('shows statuses, resolutions and what changed since each comment and decision', async () => {
    open('/projects/scarab-app/review?case=home', tagged(stored, 3));
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    key('t');
    const panel = await screen.findByRole('region', { name: 'Comments on Home page' });
    const home = within(panel).getByRole('listitem', { name: 'Comment 1, Fixed' });
    expect(home).toHaveTextContent('Fixed, waiting for you: the image changed since this comment.');
    expect(home).toHaveTextContent('Fixed in abc123: Title wraps now.');
    expect(home).toHaveTextContent('pinned at 720, 450');
    expect(document.querySelector('.pin')).toHaveTextContent('1');
    expect(within(panel).getByText('Not decided yet.')).toBeInTheDocument();

    key('j');
    const next = await screen.findByRole('region', { name: 'Comments on Checkout error' });
    expect(next).toHaveTextContent('Image changed since this comment.');
    expect(next).toHaveTextContent('The screenshot changed after this decision.');
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAttribute('aria-pressed', 'true');
    key('j');
    const last = await screen.findByRole('region', { name: 'Comments on Upgrade' });
    expect(last).toHaveTextContent('Shot removed: it is not in this revision.');
    expect(screen.getByRole('button', { name: 'Request changes' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('adds a comment pinned where the screenshot was clicked', async () => {
    const after = { ...empty, cases: { home: { comments: [{ ...fixed, status: 'open', resolution: undefined }] } } };
    const spy = open('/projects/scarab-app/review?case=home', tagged(empty, 0), tagged(after, 1));
    const layer = await screen.findByRole('button', { name: 'Comment on this screenshot' });
    layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 720, height: 450 }) as DOMRect;
    fireEvent.click(layer, { clientX: 360, clientY: 225, detail: 1 });
    const text = screen.getByLabelText('Comment pinned at 720, 450');
    expect(text).toHaveFocus();
    fireEvent.change(text, { target: { value: '  Title is cut off.  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    await saved();
    const [sent] = puts(spy);
    expect(sent?.headers).toMatchObject({ 'if-match': '"v0"', 'x-csrf-token': session.csrf });
    const comment = sent?.body.cases.home?.comments[0];
    expect(comment).toMatchObject({
      revision: 'abc123',
      shot: 'home-scarab-desktop',
      sha256: sha('a'),
      pin: { x: 720, y: 450 },
      text: 'Title is cut off.',
      status: 'open',
    });
    expect(comment?.id).toMatch(/^c-[0-9a-f-]{36}$/);
    expect(screen.queryByRole('form', { name: 'New comment' })).not.toBeInTheDocument();
  });

  it('resolves a fixed comment, and after a conflict applies the change to the newer review', async () => {
    const agentAdded = { ...changedOpen, status: 'fixed', resolution: { revision: 'abc123', note: 'Darker.' } };
    const newer = { ...stored, cases: { ...stored.cases, 'checkout-error': { comments: [agentAdded] } } };
    const conflict = () => json({ error: 'review_changed', message: 'The review changed.' }, 409);
    const spy = open(
      '/projects/scarab-app/review?case=home',
      [tagged(stored, 3), tagged(newer, 4)],
      [conflict, tagged(newer, 5)],
    );
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    key('t');
    fireEvent.click(await screen.findByRole('button', { name: 'Resolve' }));
    expect(await saved()).toHaveTextContent('Comment resolved.');
    const [first, second] = puts(spy);
    expect(first?.headers['if-match']).toBe('"v3"');
    expect(second?.headers['if-match']).toBe('"v4"');
    expect(second?.body.cases.home?.comments[0]?.status).toBe('resolved');
    expect(second?.body.cases['checkout-error']?.comments[0]?.status).toBe('fixed');
  });

  it('says plainly when a conflict leaves the change impossible, and lists refused problems', async () => {
    const reopened = { ...stored, cases: { ...stored.cases, home: { comments: [{ ...fixed, status: 'reopened' }] } } };
    const conflict = () => json({ error: 'review_changed', message: 'The review changed.' }, 409);
    open('/projects/scarab-app/review?case=home', [tagged(stored, 3), tagged(reopened, 4)], conflict);
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    key('t');
    fireEvent.click(await screen.findByRole('button', { name: 'Reopen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The review changed while you were working. That comment is now reopened, so it can no longer be reopened. Nothing was saved.',
    );
  });

  it('shows each problem of a refused write as a sentence', async () => {
    const refused = () =>
      json(
        {
          error: 'review_refused',
          message: 'Comment c-home cannot go from fixed to resolved: a rule. Case home changes decidedAt or decidedBy.',
        },
        422,
      );
    open('/projects/scarab-app/review?case=home', tagged(stored, 3), refused);
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    key('t');
    fireEvent.click(await screen.findByRole('button', { name: 'Resolve' }));
    const alert = await screen.findByRole('alert');
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'Comment c-home cannot go from fixed to resolved: a rule.',
      'Case home changes decidedAt or decidedBy.',
    ]);
    fireEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Review decisions', () => {
  it('asks before approving a case with open comments', async () => {
    const spy = open('/projects/scarab-app/review?case=upgrade', tagged(stored, 3), tagged(stored, 4));
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Upgrade' });
    await screen.findByRole('button', { name: 'Comments, 1 open' });
    key('a');
    const ask = screen.getByRole('alertdialog', { name: 'This case has 1 open comment. Approve anyway?' });
    expect(within(ask).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.keyDown(ask, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(puts(spy)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve anyway' }));
    expect(await saved()).toHaveTextContent('Approved Upgrade.');
    expect(puts(spy)[0]?.body.cases.upgrade).toEqual({ decision: 'approved', comments: [removed] });
  });

  it('requests changes with r: a case without comments asks for one first', async () => {
    const spy = open('/projects/scarab-app/review?case=home', tagged(empty, 0), tagged(empty, 1));
    await screen.findByRole('button', { name: 'Comment on this screenshot' });
    key('r');
    const form = screen.getByRole('form', { name: 'New comment' });
    const send = within(form).getByRole('button', { name: 'Comment and request changes' });
    expect(send).toBeDisabled();
    fireEvent.change(within(form).getByLabelText('Comment on this shot'), { target: { value: 'Needs a title.' } });
    fireEvent.submit(form);
    expect(await saved()).toHaveTextContent('Comment saved and changes requested.');
    const body = puts(spy)[0]?.body.cases.home;
    expect(body?.decision).toBe('changes');
    expect(body?.comments[0]).toMatchObject({ text: 'Needs a title.', status: 'open' });
    expect(body?.comments[0]).not.toHaveProperty('pin');
  });

  it('shows review status in Matrix row headers', async () => {
    open('/projects/scarab-app/review?view=matrix', tagged(stored, 3));
    const grid = await screen.findByRole('grid');
    const row = (name: string) => within(grid).getByText(name).closest('[role="rowheader"]') as HTMLElement;
    expect(await within(row('Upgrade')).findByText('changes requested')).toBeInTheDocument();
    expect(within(row('Home page')).getByText('1 fixed')).toBeInTheDocument();
    expect(within(row('Checkout error')).getByText('approved')).toHaveClass('is-ok');
  });
});
