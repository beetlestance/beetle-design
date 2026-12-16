// @vitest-environment jsdom
/* Viewers (decision 022, stage 2; option A): a Viewer's read-only Home, Review and account menu, the
   sign-in cards, and the owner's Viewers row on the Installation page. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { json, mockApi, resetStorage, type Handler } from './helpers.js';
import { revision, sha, summary } from './revision-fixture.js';

const csrf = 'c'.repeat(43);
const lena = { kind: 'viewer', name: 'Lena K.', email: 'lena@example.org', provider: 'identity.example.com' };
const owner = { kind: 'owner', name: 'Ada Owner', email: 'ada@example.com', provider: 'identity.example.com' };
const sessionOf = (account: unknown, role: string, access = 'network') => ({
  csrf,
  expiresAt: '2026-12-17T17:12:00Z',
  access,
  role,
  account,
});
const asViewer = () => json(sessionOf(lena, 'viewer'));
const project = {
  id: 'scarab-app',
  name: 'Scarab app',
  createdAt: '2026-12-13T04:30:00Z',
  latest: {
    id: 'f'.repeat(32),
    label: 'r1',
    createdAt: '2026-12-13T05:00:00Z',
    summary,
    review: { approved: 0, changes: 0, openComments: 1 },
  },
};
const REVIEW = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
const review = {
  version: 2,
  product: 'Scarab app',
  people: { admin: { name: 'Ada Owner', kind: 'owner' }, 'token:push': { name: 'Agent (push token)', kind: 'agent' } },
  cases: {
    home: {
      comments: [
        {
          id: 'c-home',
          at: '2026-12-13T03:00:00Z',
          by: 'admin',
          revision: 'f'.repeat(32),
          shot: 'home-scarab-desktop',
          sha256: sha('a'),
          text: 'Title is cut off.',
          status: 'fixed',
          resolution: { revision: 'f'.repeat(32), note: 'Wraps now.', at: '2026-12-13T04:30:00Z', by: 'token:push' },
        },
      ],
    },
  },
};

function show(path: string, api: Record<string, Handler | Handler[]>) {
  const spy = mockApi({
    'GET /api/v1/auth/oidc': () => json({ provider: 'identity.example.com', sessionHours: 8, owned: true }),
    ...api,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  );
  return spy;
}
const asked = (spy: ReturnType<typeof mockApi>, path: string) => spy.mock.calls.some(([url]) => url === path);
const writes = (spy: ReturnType<typeof mockApi>) =>
  spy.mock.calls.filter(([, init]) => (init?.method ?? 'GET') !== 'GET');

beforeEach(resetStorage);

describe('a Viewer', () => {
  it('sees the projects read only: no Add project, uploads or Remove', async () => {
    const spy = show('/', {
      'GET /api/v1/session': asViewer,
      'GET /api/v1/projects': () => json({ projects: [project] }),
    });
    expect(await screen.findByRole('link', { name: 'Scarab app' })).toBeInTheDocument();
    const title = screen.getByRole('heading', { level: 1, name: 'Home' }).parentElement as HTMLElement;
    expect(within(title).getByText('Read only')).toHaveAttribute(
      'data-tip',
      expect.stringMatching(/^Read only: You are a Viewer/),
    );
    expect(screen.queryByRole('button', { name: 'Add project' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
    expect(asked(spy, '/api/v1/activity')).toBe(false);
  });

  it('has an account menu with their own name and email, read only, and no Installation', async () => {
    show('/', { 'GET /api/v1/session': asViewer, 'GET /api/v1/projects': () => json({ projects: [] }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Lena K.' }));
    const menu = screen.getByRole('group', { name: 'Account' });
    expect(menu).toHaveTextContent('lena@example.org');
    expect(menu).toHaveTextContent('Viewer · signed in with identity.example.com');
    expect(menu).toHaveTextContent('Read only. You can open every project and shared link, and export comments.');
    expect(within(menu).queryByRole('link', { name: 'Installation' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('opens a shared link read only, with the comments open; c and a say why instead of failing', async () => {
    const spy = show('/projects/scarab-app/review?case=home&shot=home-scarab-desktop', {
      'GET /api/v1/session': asViewer,
      'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
      [`GET ${REVIEW}`]: () => json(review, 200, { etag: '"v1"' }),
    });
    const panel = await screen.findByRole('region', { name: /^Comments on/ });
    expect(await within(panel).findByText('Title is cut off.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'New comment' })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
    const loop = screen.getByRole('navigation', { name: 'Cases' });
    expect(within(loop).getByText('Read only')).toBeInTheDocument();
    expect(within(loop).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(within(loop).queryByRole('button', { name: 'Request changes' })).not.toBeInTheDocument();
    for (const k of ['c', 'a', 'r']) {
      act(() => void fireEvent.keyDown(document.body, { key: k }));
      expect(
        await screen.findByText(
          'Read only: the owner comments and decides. You can open every case and export comments.',
        ),
      ).toBeInTheDocument();
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(writes(spy)).toEqual([]);
  });

  it('shows the Read only note in its own pill on Matrix', async () => {
    show('/projects/scarab-app/review?view=matrix', {
      'GET /api/v1/session': asViewer,
      'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
      [`GET ${REVIEW}`]: () => json(review, 200, { etag: '"v1"' }),
    });
    expect(await screen.findByRole('main', { name: 'Matrix' })).toBeInTheDocument();
    expect(await screen.findByText('Read only')).toBeInTheDocument();
  });
});

describe('sign-in cards', () => {
  const signIn = () => json({ error: 'oidc_required', message: 'Sign in to Beetle Design.' }, 401);
  const ended = () => json({ error: 'session_ended', message: 'Your session ended. Sign in again.' }, 401);

  it('asks to sign in to open a shared link, and comes back to it', async () => {
    show('/projects/scarab-app/review?case=home', {
      'GET /api/v1/projects/scarab-app/revisions/latest': signIn,
      'GET /api/v1/session': signIn,
    });
    const card = await screen.findByRole('region', { name: 'Sign in to open this link' });
    expect(card).toHaveTextContent('Only the owner and the people they allow can open it.');
    expect(await within(card).findByRole('link', { name: 'Sign in with identity.example.com' })).toHaveAttribute(
      'href',
      '/api/v1/auth/oidc/start?return_to=%2Fprojects%2Fscarab-app%2Freview%3Fcase%3Dhome',
    );
  });

  it('says the session ended when the installation does', async () => {
    show('/', { 'GET /api/v1/projects': ended, 'GET /api/v1/session': ended, 'GET /api/v1/activity': ended });
    const card = await screen.findByRole('region', { name: 'Your session ended' });
    expect(card).toHaveTextContent('Sessions last 8 hours, and end at once if the owner removes your access.');
    expect(within(card).getByRole('link', { name: 'Sign in again' })).toBeInTheDocument();
  });

  it('explains an unverified email to a Viewer, naming no email', async () => {
    show('/?sign_in=email_unverified', { 'GET /api/v1/projects': signIn, 'GET /api/v1/session': signIn });
    const card = await screen.findByRole('region', { name: 'Email not verified' });
    expect(await within(card).findByText(/Viewers are let in by email, so it must be\./)).toBeInTheDocument();
    expect(card).not.toHaveTextContent('@');
  });
});

const entries = [
  {
    id: 'v1',
    kind: 'domain',
    value: 'example.com',
    createdAt: '2026-12-16T09:00:00Z',
    people: [
      { name: 'Maria K.', email: 'maria@example.com', signedInAt: '2026-12-17T09:00:00Z', sessions: 1 },
      { name: 'Tom R.', email: 'tom@example.com', signedInAt: '2026-12-15T18:02:00Z', sessions: 0 },
    ],
    sessions: 1,
    sessionsEnding: 1,
  },
  {
    id: 'v2',
    kind: 'email',
    value: 'sam.ortiz@example.net',
    createdAt: '2026-12-17T09:00:00Z',
    people: [],
    sessions: 0,
    sessionsEnding: 0,
  },
];
const installation = (access: string) => ({
  access,
  origin: access === 'network' ? 'https://design.example.com' : 'http://127.0.0.1:4570',
  provider:
    access === 'network'
      ? { host: 'identity.example.com', issuer: 'https://identity.example.com/realms/example', clientId: 'design' }
      : null,
  owner: access === 'network' ? { name: 'Ada Owner', email: 'ada@example.com' } : null,
  pushToken: { configured: false, createdAt: null },
  sessionHours: 8,
});
const ownerApi = (access: string) => ({
  'GET /api/v1/installation': () => json(installation(access)),
  'GET /api/v1/sessions': () => json({ sessionHours: 8, total: 0, sessions: [] }),
  'GET /api/v1/session': () => json(sessionOf(owner, 'owner', access)),
});

describe('the Viewers row', () => {
  it('lists the entries, with who signed in and the browsers now', async () => {
    show('/installation', {
      ...ownerApi('network'),
      'GET /api/v1/viewers': () => json({ access: 'network', limit: 1000, entries }),
    });
    const row = await screen.findByRole('region', { name: 'Viewers' });
    expect(await within(row).findByText('2 entries')).toBeInTheDocument();
    const list = within(row).getByRole('list', { name: 'Allowed as Viewers' });
    expect(list).toHaveTextContent('@example.com');
    expect(list).toHaveTextContent(
      /Every verified email at example\.com, not its subdomains · 2 people have signed in · 1 browser now · added/,
    );
    expect(list).toHaveTextContent(/Has not signed in yet · added/);
    expect(row).toHaveTextContent('does not include eu.example.com');
  });

  it('says why an entry is refused, under the field', async () => {
    const refuse = () =>
      json(
        {
          error: 'invalid_viewer_entry',
          message: 'Wildcards are not allowed. Add each domain on its own, for example @eu.example.com.',
          reason: 'wildcard',
        },
        400,
      );
    show('/installation', {
      ...ownerApi('network'),
      'GET /api/v1/viewers': () => json({ access: 'network', limit: 1000, entries: [] }),
      'POST /api/v1/viewers': refuse,
    });
    const row = await screen.findByRole('region', { name: 'Viewers' });
    expect(await within(row).findByText(/Nobody else can sign in yet/)).toBeInTheDocument();
    const field = within(row).getByRole('textbox', { name: 'Email or @domain' });
    fireEvent.click(within(row).getByRole('button', { name: 'Add' }));
    expect(await within(row).findByRole('alert')).toHaveTextContent('Enter an email, or @ and a domain.');
    fireEvent.change(field, { target: { value: '@*.example.com' } });
    fireEvent.submit(field);
    expect(await within(row).findByRole('alert')).toHaveTextContent('Wildcards are not allowed.');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveValue('@*.example.com');
  });

  it('adds an entry with the CSRF token and clears the field', async () => {
    const added = { ...entries[1], id: 'v3', value: 'lena@example.org' };
    const spy = show('/installation', {
      ...ownerApi('network'),
      'GET /api/v1/viewers': () => json({ access: 'network', limit: 1000, entries: [] }),
      'POST /api/v1/viewers': () => json(added, 201),
    });
    const row = await screen.findByRole('region', { name: 'Viewers' });
    const field = await within(row).findByRole('textbox', { name: 'Email or @domain' });
    fireEvent.change(field, { target: { value: ' Lena@example.org ' } });
    fireEvent.submit(field);
    expect(await within(row).findByText('Added lena@example.org. They can sign in now.')).toBeInTheDocument();
    expect(field).toHaveValue('');
    const post = spy.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ entry: 'Lena@example.org' });
    expect((post?.[1]?.headers as Record<string, string>)['x-csrf-token']).toBe(csrf);
  });

  it('asks in place before removing, and says how many browsers were signed out', async () => {
    let listed = entries;
    show('/installation', {
      ...ownerApi('network'),
      'GET /api/v1/viewers': () => json({ access: 'network', limit: 1000, entries: listed }),
      'DELETE /api/v1/viewers/v1': () => {
        listed = entries.slice(1);
        return json({ sessionsEnded: 1 });
      },
    });
    const row = await screen.findByRole('region', { name: 'Viewers' });
    const remove = await within(row).findByRole('button', { name: 'Remove @example.com' });
    fireEvent.click(remove);
    expect(row).toHaveTextContent('Remove @example.com?');
    expect(row).toHaveTextContent(
      '1 browser signed in through it is signed out now. Anyone who also matches another entry keeps access.',
    );
    const cancel = within(row).getByRole('button', { name: 'Cancel' });
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.keyDown(cancel, { key: 'Escape' });
    expect(within(row).getByRole('button', { name: 'Remove @example.com' })).toHaveFocus();
    fireEvent.click(within(row).getByRole('button', { name: 'Remove @example.com' }));
    fireEvent.click(within(row).getByRole('button', { name: 'Remove @example.com now' }));
    expect(await within(row).findByText('Removed @example.com. 1 browser was signed out.')).toBeInTheDocument();
    await waitFor(() => expect(row).not.toHaveTextContent('Every verified email at example.com'));
  });

  it('is network only on a local installation, with no field', async () => {
    const spy = show('/installation', ownerApi('local'));
    const row = await screen.findByRole('region', { name: 'Viewers' });
    expect(row).toHaveTextContent('Network only');
    expect(within(row).queryByRole('textbox')).not.toBeInTheDocument();
    expect(asked(spy, '/api/v1/viewers')).toBe(false);
  });
});
