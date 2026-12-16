// @vitest-environment jsdom
/* Identity (decision 022): the account in Home's pill, and the Installation page with its push
   token and its sessions. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { json, mockApi, noActivity, resetStorage, type Handler } from './helpers.js';

const csrf = 'c'.repeat(43);
const owner = { kind: 'owner', name: 'Ada Owner', email: 'ada@example.com', provider: 'identity.example.com' };
const localAccount = { kind: 'local', name: 'Owner', email: null, provider: null };
const sessionOf = (account: unknown, access = 'network', role = 'owner') => ({
  csrf,
  expiresAt: '2026-12-16T17:12:00Z',
  access,
  role,
  account,
});
const signInNeeded = () => json({ error: 'oidc_required', message: 'Sign in to Beetle Design.' }, 401);
const network = {
  access: 'network',
  origin: 'https://design.example.com',
  provider: { host: 'identity.example.com', issuer: 'https://identity.example.com/realms/example', clientId: 'design' },
  owner: { name: 'Ada Owner', email: 'ada@example.com' },
  pushToken: { configured: true, createdAt: '2026-12-14T16:05:00Z' },
  sessionHours: 8,
};
const local = {
  access: 'local',
  origin: 'http://127.0.0.1:4570',
  provider: null,
  owner: null,
  pushToken: { configured: false, createdAt: null },
  sessionHours: 8,
};
const firefox = {
  id: 's1',
  current: true,
  browser: 'Firefox on macOS',
  address: '10.0.4.17',
  createdAt: '2026-12-16T09:12:00Z',
  expiresAt: '2026-12-16T17:12:00Z',
};
const chrome = {
  id: 's2',
  current: false,
  browser: 'Chrome on Windows',
  address: '10.0.4.22',
  createdAt: '2026-12-15T18:40:00Z',
  expiresAt: '2026-12-16T02:40:00Z',
};
const sessions = (list: unknown[]) => json({ sessionHours: 8, total: list.length, sessions: list });

function show(path: string, api: Record<string, Handler | Handler[]>) {
  const spy = mockApi({
    'GET /api/v1/activity': noActivity,
    'GET /api/v1/auth/oidc': () => json({ provider: 'identity.example.com', sessionHours: 8, owned: true }),
    ...api,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { spy, router };
}

const deletes = (spy: ReturnType<typeof mockApi>) =>
  spy.mock.calls
    .filter(([, init]) => init?.method === 'DELETE')
    .map(([path, init]) => [String(path), (init?.headers as Record<string, string>)['x-csrf-token']]);

beforeEach(resetStorage);

describe('Home account', () => {
  it('shows the owner in the pill, and a menu with who, the provider, Installation and Sign out', async () => {
    let signedIn = true;
    const { spy } = show('/', {
      'GET /api/v1/projects': () => (signedIn ? json({ projects: [] }) : signInNeeded()),
      'GET /api/v1/session': () => (signedIn ? json(sessionOf(owner)) : signInNeeded()),
      'DELETE /api/v1/session': () => {
        signedIn = false;
        return json(null, 204);
      },
    });
    const button = await screen.findByRole('button', { name: 'Ada Owner' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(within(button).getByText('AO')).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(button);
    const menu = screen.getByRole('group', { name: 'Account' });
    expect(menu).toHaveTextContent('ada@example.com');
    expect(menu).toHaveTextContent('Owner of this installation · signed in with identity.example.com');
    expect(within(menu).getByRole('link', { name: 'Installation' })).toHaveAttribute('href', '/installation');
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Account' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.click(within(screen.getByRole('group', { name: 'Account' })).getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('region', { name: 'Sign in to Beetle Design' })).toBeInTheDocument();
    expect(deletes(spy)).toEqual([['/api/v1/session', csrf]]);
    expect(screen.queryByRole('button', { name: 'Ada Owner' })).not.toBeInTheDocument();
  });

  it('is Owner on a local installation, with Installation and no Sign out', async () => {
    show('/', {
      'GET /api/v1/projects': () => json({ projects: [] }),
      'GET /api/v1/session': () => json(sessionOf(localAccount, 'local')),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Owner' }));
    const menu = screen.getByRole('group', { name: 'Account' });
    expect(menu).toHaveTextContent('Owner of this installation · no sign-in on this machine');
    expect(within(menu).queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('group', { name: 'Account' })).not.toBeInTheDocument();
  });
});

describe('Installation', () => {
  it('shows access, the provider, the owner, the push token and each signed-in browser', async () => {
    show('/installation', {
      'GET /api/v1/installation': () => json(network),
      'GET /api/v1/sessions': () => sessions([firefox, chrome]),
      'GET /api/v1/session': () => json(sessionOf(owner)),
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Installation' })).toBeInTheDocument();
    expect(await screen.findByText('design.example.com')).toBeInTheDocument();
    const row = (name: string) => screen.getByRole('region', { name });
    expect(row('Access')).toHaveTextContent('Network · https://design.example.com');
    expect(row('Sign-in provider')).toHaveTextContent('identity.example.com');
    expect(row('Sign-in provider')).toHaveTextContent('https://identity.example.com/realms/example · client design');
    expect(row('Owner')).toHaveTextContent('Ada Owner');
    expect(row('Owner')).toHaveTextContent('ada@example.com');
    expect(row('Owner')).toHaveTextContent('Changing BEETLE_DESIGN_OIDC_OWNER_EMAIL later does not move ownership.');
    expect(row('Push token')).toHaveTextContent(/Set · created /);
    expect(row('Push token')).toHaveTextContent('Their work shows as ›_Agent (push token).');
    const list = await within(row('Sessions')).findByRole('list', { name: 'Signed-in browsers' });
    expect(row('Sessions')).toHaveTextContent('2 browsers signed in · each lasts 8 hours');
    const [mine, other] = within(list).getAllByRole('listitem');
    expect(mine).toHaveTextContent('Firefox on macOS');
    expect(mine).toHaveTextContent('This browser');
    expect(mine).toHaveTextContent('from 10.0.4.17 · ends');
    expect(within(mine as HTMLElement).queryByRole('button')).not.toBeInTheDocument();
    expect(within(other as HTMLElement).getByRole('button', { name: /^Sign out Chrome on Windows/ })).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Ada Owner' })).toBeInTheDocument();
  });

  it('signs out another browser, then everywhere, which ends this one and asks to sign in', async () => {
    let list = [firefox, chrome];
    let signedIn = true;
    const { spy, router } = show('/installation', {
      'GET /api/v1/installation': () => (signedIn ? json(network) : signInNeeded()),
      'GET /api/v1/sessions': () => (signedIn ? sessions(list) : signInNeeded()),
      'GET /api/v1/session': () => (signedIn ? json(sessionOf(owner)) : signInNeeded()),
      'GET /api/v1/projects': () => signInNeeded(),
      'DELETE /api/v1/sessions/s2': () => {
        list = [firefox];
        return json(null, 204);
      },
      'DELETE /api/v1/sessions': () => {
        signedIn = false;
        return json(null, 204);
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Sign out Chrome on Windows/ }));
    expect(await screen.findByText('Signed out Chrome on Windows.')).toHaveAttribute('role', 'status');
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Sessions' })).toHaveTextContent('1 browser signed in'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    expect(await screen.findByRole('region', { name: 'Sign in to Beetle Design' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(deletes(spy)).toEqual([
      ['/api/v1/sessions/s2', csrf],
      ['/api/v1/sessions', csrf],
    ]);
  });

  it('on a local installation: anyone at the machine, no provider, and a new session after Sign out everywhere', async () => {
    const { spy } = show('/installation', {
      'GET /api/v1/installation': () => json(local),
      'GET /api/v1/sessions': () => sessions([firefox]),
      'GET /api/v1/session': () => json(sessionOf(localAccount, 'local')),
      'DELETE /api/v1/sessions': () => json(null, 204),
    });
    expect(await screen.findByText('local, this machine only')).toBeInTheDocument();
    const row = (name: string) => screen.getByRole('region', { name });
    expect(row('Access')).toHaveTextContent('Local · this machine only, http://127.0.0.1:4570');
    expect(row('Access')).toHaveTextContent('Comments and decisions are signed Owner.');
    expect(screen.queryByRole('region', { name: 'Sign-in provider' })).not.toBeInTheDocument();
    expect(row('Owner')).toHaveTextContent('Anyone at this machine');
    expect(row('Push token')).toHaveTextContent(/Not set/);
    expect(await within(row('Sessions')).findByText('1 browser')).toBeInTheDocument();
    expect(within(row('Sessions')).queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Owner' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    expect(await screen.findByText('Signed out everywhere. This browser started a new session.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Installation' })).toBeInTheDocument();
    expect(deletes(spy)).toEqual([['/api/v1/sessions', csrf]]);
  });

  it('manages the push token in a dialog and shows the new creation time', async () => {
    const token = `bdp_${'x'.repeat(43)}`;
    let facts: object = local;
    show('/installation', {
      'GET /api/v1/installation': () => json(facts),
      'GET /api/v1/sessions': () => sessions([firefox]),
      'GET /api/v1/session': () => json(sessionOf(localAccount, 'local')),
      'GET /api/v1/push-token': () => json({ configured: false }, 200, { etag: '"none"' }),
      'PUT /api/v1/push-token': () => {
        facts = { ...local, pushToken: { configured: true, createdAt: '2026-12-16T09:30:00Z' } };
        return json({ token });
      },
    });
    const manage = await screen.findByRole('button', { name: 'Manage push token' });
    fireEvent.click(manage);
    const dialog = await screen.findByRole('dialog', { name: 'Push token' });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Create push token' }));
    expect(await within(dialog).findByText(token)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('region', { name: 'Push token' })).toHaveTextContent(/Set · created /));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says only the owner may see it when the installation refuses', async () => {
    show('/installation', {
      'GET /api/v1/installation': () =>
        json({ error: 'owner_required', message: 'Only the owner of this installation can do that.' }, 403),
      'GET /api/v1/session': () => signInNeeded(),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the owner of this installation can do that.');
  });
});
