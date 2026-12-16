// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { json, mockApi, noActivity, renderHome } from './helpers.js';

const empty = () => json({ projects: [] });

describe('Home', () => {
  it('shows the first-run card on an empty installation', async () => {
    mockApi({ 'GET /api/v1/projects': empty, 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Review every screen before it is built.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage push token' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('creates or replaces a push token only after confirmation and reveals it once', async () => {
    const token = `bdp_${'x'.repeat(43)}`;
    const csrf = 'c'.repeat(43);
    const fetch = mockApi({
      'GET /api/v1/projects': empty,
      'GET /api/v1/activity': noActivity,
      'GET /api/v1/push-token': () => json({ configured: true }, 200, { etag: '"v1"' }),
      'GET /api/v1/session': () =>
        json({
          csrf,
          expiresAt: '2026-12-14T08:00:00Z',
          access: 'local',
          role: 'owner',
          account: { kind: 'local', name: 'Owner', email: null, provider: null },
        }),
      'PUT /api/v1/push-token': (init) => {
        expect(init.headers).toMatchObject({ 'x-csrf-token': csrf, 'if-match': '"v1"' });
        return json({ token });
      },
    });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Manage push token' }));
    const replace = await screen.findByRole('button', { name: 'Replace push token' });
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
    fireEvent.click(replace);
    expect(await screen.findByText(token)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText(token)).not.toBeInTheDocument();
  });

  it('lists projects with the review progress of their latest revision', async () => {
    const summary = {
      cases: 205,
      shots: 490,
      skins: 2,
      viewports: 3,
      boards: 170,
      scannedShots: 39,
      findings: 12,
      missingShots: 6,
    };
    const review = { approved: 12, changes: 3, openComments: 1 };
    const latest = { id: 'r1', label: 'abc123', createdAt: '2026-12-13T05:00:00Z', summary, review };
    const none = { ...latest, id: 'r2', review: { approved: 0, changes: 0, openComments: 0 } };
    mockApi({
      'GET /api/v1/projects': () =>
        json({
          projects: [
            { id: 'p1', name: 'Scarab app', createdAt: '2026-12-13T04:30:00Z', latest },
            { id: 'p2', name: 'Docs site', createdAt: '2026-12-12T04:30:00Z', latest: none },
            { id: 'p3', name: 'Empty', createdAt: '2026-12-11T04:30:00Z', latest: null },
          ],
        }),
      'GET /api/v1/activity': noActivity,
    });
    renderHome();
    const row = (await screen.findByRole('link', { name: 'Scarab app' })).closest('li') as HTMLElement;
    expect(row).toHaveTextContent('Revision abc123 · imported');
    expect(row).toHaveTextContent('12 approved3 changes1 open comment190 of 205 not reviewed');
    expect(
      within(row).getByRole('img', { name: '12 approved, 3 changes requested, 190 not reviewed of 205' }),
    ).toBeVisible();
    expect(within(row).getByRole('button', { name: 'Remove Scarab app' })).toBeInTheDocument();
    // Bundle problem counts stay on the project's own screens.
    expect(row).not.toHaveTextContent(/missing|scanned|findings/);
    const docs = screen.getByRole('link', { name: 'Docs site' }).closest('li') as HTMLElement;
    expect(docs).toHaveTextContent('0 open comments205 of 205 not reviewed');
    expect(screen.getByText('No revision yet')).toBeInTheDocument();
    expect(screen.getByText('3 on this installation')).toBeInTheDocument();
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
  });

  it('says the installation is not answering, and Retry recovers', async () => {
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    const fetch = mockApi({
      'GET /api/v1/projects': [offline, empty],
      'GET /api/v1/activity': [offline, noActivity],
    });
    renderHome();
    expect(await screen.findByRole('alert')).toHaveTextContent('Beetle Design is not answering');
    // The upload activity is asked for once the session says this is not a Viewer.
    await waitFor(() => expect(fetch.mock.calls.some(([path]) => path === '/api/v1/activity')).toBe(true));
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: /Review every screen/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never shows an answer that breaks the contract as a project list', async () => {
    mockApi({ 'GET /api/v1/projects': () => json({ projects: [{ id: 'p1' }] }), 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
  });

  it('starts a session on loopback without asking, then lists projects', async () => {
    const session = {
      csrf: 'c'.repeat(43),
      expiresAt: '2026-12-14T08:00:00Z',
      access: 'local',
      role: 'owner',
      account: { kind: 'local', name: 'Owner', email: null, provider: null },
    };
    const missing = () => json({ error: 'session_required', message: 'Start a session first.' }, 401);
    const fetch = mockApi({
      'GET /api/v1/projects': [missing, empty],
      'GET /api/v1/activity': [missing, noActivity],
      'POST /api/v1/session': () => json(session, 201),
    });
    renderHome();
    expect(await screen.findByRole('heading', { name: /Review every screen/ })).toBeInTheDocument();
    const exchange = fetch.mock.calls.find(([path, init]) => path === '/api/v1/session' && init?.method === 'POST');
    expect(exchange?.[1]?.headers).toMatchObject({ 'x-beetle-design': 'session' });
  });

  it('offers the OIDC sign-in card for a network installation', async () => {
    const signIn = () => json({ error: 'oidc_required', message: 'Sign in to Beetle Design.' }, 401);
    const fetch = mockApi({
      'GET /api/v1/projects': signIn,
      'GET /api/v1/activity': signIn,
      'GET /api/v1/auth/oidc': () => json({ provider: 'identity.example.com', sessionHours: 8, owned: true }),
    });
    renderHome();
    const card = await screen.findByRole('region', { name: 'Sign in to Beetle Design' });
    const button = await within(card).findByRole('link', { name: 'Sign in with identity.example.com' });
    expect(button).toHaveAttribute('href', '/api/v1/auth/oidc/start?return_to=%2F');
    expect(card).toHaveTextContent(
      `${window.location.host} · for the owner and the Viewers they allow, with identity.example.com.`,
    );
    expect(card).toHaveTextContent(
      'Viewers open every project and shared link, read only. Your session lasts 8 hours.',
    );
    expect(screen.queryByText('Beetle Design is not answering')).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  describe('sign-in that did not finish', () => {
    const signedOut = (owned = true) =>
      mockApi({
        'GET /api/v1/projects': () => json({ error: 'oidc_required', message: 'Sign in to Beetle Design.' }, 401),
        'GET /api/v1/activity': () => json({ error: 'oidc_required', message: 'Sign in to Beetle Design.' }, 401),
        'GET /api/v1/auth/oidc': () => json({ provider: 'identity.example.com', sessionHours: 8, owned }),
      });

    it('asks for the owner on the first sign-in, naming the setting rather than the email', async () => {
      signedOut(false);
      renderHome();
      const card = await screen.findByRole('region', { name: 'Set up the owner' });
      expect(card).toHaveTextContent('Sign in with the email set in BEETLE_DESIGN_OIDC_OWNER_EMAIL.');
      expect(within(card).getByRole('link', { name: 'Sign in with identity.example.com' })).toHaveAttribute(
        'href',
        '/api/v1/auth/oidc/start?return_to=%2F',
      );
    });

    it('explains an unverified email and returns to the page the sign-in left', async () => {
      signedOut(false);
      renderHome('/?sign_in=email_unverified&return_to=%2Fsample%3Frevision%3D1');
      const card = await screen.findByRole('region', { name: 'Email not verified' });
      expect(
        await within(card).findByText(
          'Verify the email with identity.example.com, then sign in again. Nothing was saved.',
        ),
      ).toBeInTheDocument();
      expect(within(card).getByRole('link', { name: 'Sign in again' })).toHaveAttribute(
        'href',
        '/api/v1/auth/oidc/start?return_to=%2Fsample%3Frevision%3D1',
      );
    });

    it('asks the provider for another account when the wrong one signed in', async () => {
      signedOut();
      renderHome('/?sign_in=not_allowed');
      const card = await screen.findByRole('region', { name: 'No access to this installation' });
      expect(card).toHaveTextContent('The account you signed in with is not the owner and is not allowed as a Viewer.');
      expect(within(card).getByRole('link', { name: 'Use another account' })).toHaveAttribute(
        'href',
        '/api/v1/auth/oidc/start?return_to=%2F&prompt=login',
      );
    });

    it.each([
      ['expired', 'Sign-in expired'],
      ['failed', 'Sign-in did not finish'],
      ['unavailable', 'identity.example.com is not answering'],
      ['busy', 'Too many sign-in attempts'],
    ])('names the %s case and offers to sign in again', async (problem, title) => {
      signedOut();
      renderHome(`/?sign_in=${problem}`);
      const card = await screen.findByRole('region', { name: title });
      expect(card).not.toHaveTextContent(/oidc_|error/);
      expect(within(card).getByRole('link', { name: 'Sign in again' })).toBeInTheDocument();
    });

    it('ignores an unknown reason', async () => {
      signedOut();
      renderHome('/?sign_in=<script>');
      expect(await screen.findByRole('region', { name: 'Sign in to Beetle Design' })).toBeInTheDocument();
    });
  });

  it('still offers sign-in when the provider cannot be read', async () => {
    const signIn = () => json({ error: 'oidc_required', message: 'Sign in to Beetle Design.' }, 401);
    mockApi({
      'GET /api/v1/projects': signIn,
      'GET /api/v1/activity': signIn,
      'GET /api/v1/auth/oidc': () => json({ error: 'not_found', message: 'Not found.' }, 404),
    });
    renderHome();
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/api/v1/auth/oidc/start?return_to=%2F',
    );
  });

  it('links to the user docs that ship with the installation', async () => {
    mockApi({ 'GET /api/v1/projects': empty, 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs/');
  });
});
