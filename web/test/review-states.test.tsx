// @vitest-environment jsdom
/* Review's states beside the normal screen: opening, a failed save, every case reviewed, and a
   review changed outside this browser. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { json, mockApi, resetStorage, type Handler } from './helpers.js';
import { revision, sha } from './revision-fixture.js';

const REVISION = 'GET /api/v1/projects/scarab-app/revisions/latest';
const CURRENT = 'f'.repeat(32);
const REVIEW_PATH = `/api/v1/projects/scarab-app/revisions/${CURRENT}/review.json`;
const session = {
  csrf: 's'.repeat(43),
  expiresAt: '2026-12-14T08:00:00Z',
  access: 'local',
  role: 'owner',
  account: { kind: 'local', name: 'Owner', email: null, provider: null },
};

const comment = (id: string, shot: string, status: string) => ({
  id,
  at: '2026-12-13T03:00:00Z',
  by: 'admin',
  revision: CURRENT,
  shot,
  sha256: sha('a'),
  text: 'Too faint.',
  status,
  ...(status === 'fixed' ? { resolution: { revision: CURRENT, note: 'Darker.' } } : {}),
});
const approved = (comments: unknown[]) => ({
  decision: 'approved',
  decidedAt: '2026-12-13T04:00:00Z',
  decidedBy: 'admin',
  decidedOn: { revision: CURRENT, shots: {} },
  comments,
});
/** Home and Checkout error approved; Upgrade has an open comment and no decision yet. */
const twoOfThree = {
  version: 2,
  product: 'Scarab app',
  cases: {
    home: approved([]),
    'checkout-error': approved([comment('c-checkout', 'checkout-error-scarab-desktop', 'open')]),
    upgrade: { comments: [comment('c-upgrade', 'upgrade-scarab-desktop', 'open')] },
  },
};
const allThree = {
  ...twoOfThree,
  cases: { ...twoOfThree.cases, upgrade: { ...approved(twoOfThree.cases.upgrade.comments), decision: 'changes' } },
};

const tagged =
  (body: unknown, version: number): Handler =>
  () =>
    json(body, 200, { etag: `"v${version}"` });

function open(path: string, routesOf: Record<string, Handler | Handler[]>, client = new QueryClient()) {
  client.setDefaultOptions({ queries: { retry: false } });
  const spy = mockApi({ 'GET /api/v1/session': () => json(session), ...routesOf });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { spy, router };
}

const key = (k: string) => act(() => void fireEvent.keyDown(document.body, { key: k }));

beforeEach(resetStorage);

describe('Review states', () => {
  it('keeps the loop and the dock dimmed while the revision opens, with the name and count Home knew', async () => {
    const client = new QueryClient();
    const latest = { id: CURRENT, label: 'abc123', createdAt: '2026-12-13T05:00:00Z' };
    client.setQueryData(['projects'], {
      projects: [
        {
          id: 'scarab-app',
          name: 'Scarab app',
          createdAt: '2026-12-13T04:00:00Z',
          latest: {
            ...latest,
            summary: revision.revision.summary,
            review: { approved: 0, changes: 0, openComments: 0 },
          },
        },
      ],
    });
    open('/projects/scarab-app/review', { [REVISION]: () => new Promise<Response>(() => undefined) }, client);
    expect(await screen.findByRole('status')).toHaveTextContent('Opening 3 cases');
    expect(within(screen.getByRole('navigation', { name: 'Path' })).getByText('Scarab app')).toBeInTheDocument();
    expect(document.querySelector('.rv-loop.is-idle')).toHaveAttribute('inert');
    expect(document.querySelector('.rv-dock-zone.is-idle')).toHaveAttribute('inert');
  });

  it('says a failed save in a banner with Try again, then shows every case reviewed', async () => {
    const failed = () => json({ error: 'write_failed', message: 'The disk is full.' }, 500);
    const { spy, router } = open('/projects/scarab-app/review?case=upgrade', {
      [REVISION]: () => json(revision),
      [`GET ${REVIEW_PATH}`]: tagged(twoOfThree, 3),
      [`PUT ${REVIEW_PATH}`]: [failed, tagged(allThree, 4)],
    });
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Upgrade' });
    await screen.findByRole('button', { name: 'Comments, 1 open' });
    key('r');
    const banner = await screen.findByRole('alert');
    expect(banner).toHaveClass('banner');
    expect(banner).toHaveTextContent(
      'Request changes was not saved. The disk is full. The case is still not reviewed.',
    );
    fireEvent.click(within(banner).getByRole('button', { name: 'Try again' }));
    const done = await screen.findByRole('heading', { level: 2, name: 'All 3 cases reviewed' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const card = done.parentElement as HTMLElement;
    expect(card).toHaveTextContent('2 approved · 1 changes requested · 2 open comments');
    expect(card).toHaveTextContent(/^.*Next: an agent reads this review through the API/);
    expect(within(card).queryByRole('button', { name: /Export|Copy/ })).not.toBeInTheDocument();
    expect(spy.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(2);
    fireEvent.click(within(card).getByRole('button', { name: 'Back to the first case' }));
    await waitFor(() => expect(screen.queryByText(/cases reviewed/)).not.toBeInTheDocument());
    expect(new URL(router.state.location.search, 'http://x').searchParams.get('case')).not.toBe('upgrade');
  });

  it('does not show every case reviewed when a complete review opens', async () => {
    open('/projects/scarab-app/review?case=upgrade', {
      [REVISION]: () => json(revision),
      [`GET ${REVIEW_PATH}`]: tagged(allThree, 3),
    });
    await screen.findByRole('button', { name: 'Comments, 1 open' });
    expect(screen.queryByText(/cases reviewed/)).not.toBeInTheDocument();
  });

  it('says when the review changed outside this browser, and Reload reads it again', async () => {
    const fixedNow = {
      ...twoOfThree,
      cases: {
        ...twoOfThree.cases,
        upgrade: { comments: [comment('c-upgrade', 'upgrade-scarab-desktop', 'fixed')] },
      },
    };
    open('/projects/scarab-app/review?case=upgrade', {
      [REVISION]: () => json(revision),
      [`GET ${REVIEW_PATH}`]: [tagged(twoOfThree, 3), tagged(fixedNow, 4)],
    });
    await screen.findByRole('button', { name: 'Comments, 1 open' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      window.dispatchEvent(new Event('focus'));
    });
    const banner = await screen.findByText(/changed outside this browser/);
    expect(banner.closest('.banner')).toHaveAttribute('role', 'status');
    expect(banner).toHaveTextContent(
      'The review was changed outside this browser, probably by an agent: 1 comment is now marked fixed.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(await screen.findByRole('button', { name: 'Comments' })).toBeInTheDocument();
    expect(screen.queryByText(/changed outside this browser/)).not.toBeInTheDocument();
  });
});
