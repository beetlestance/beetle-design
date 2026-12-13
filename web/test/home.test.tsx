// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { json, mockApi, noActivity, renderHome } from './helpers.js';

const empty = () => json({ projects: [] });

describe('Home', () => {
  it('shows the first-run card on an empty installation', async () => {
    mockApi({ 'GET /api/v1/projects': empty, 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Review every screen before it is built.' })).toBeInTheDocument();
    expect(screen.getByText('docker compose run --rm setup token')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists projects with the counts of their latest revision, never hiding unscanned shots', async () => {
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
    const latest = { id: 'r1', label: 'abc123', createdAt: '2026-12-13T05:00:00Z', summary };
    mockApi({
      'GET /api/v1/projects': () =>
        json({ projects: [{ id: 'p1', name: 'Scarab app', createdAt: '2026-12-13T04:30:00Z', latest }] }),
      'GET /api/v1/activity': noActivity,
    });
    renderHome();
    expect(await screen.findByText('Scarab app')).toBeInTheDocument();
    expect(screen.getByText('6 expected shots missing')).toBeInTheDocument();
    expect(screen.getByText('39 scanned, 451 not scanned')).toBeInTheDocument();
    expect(screen.getByText(/abc123, arrived/)).toBeInTheDocument();
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
  });

  it('says the installation is not answering, and Retry recovers', async () => {
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    mockApi({ 'GET /api/v1/projects': [offline, empty], 'GET /api/v1/activity': [offline, noActivity] });
    renderHome();
    expect(await screen.findByRole('alert')).toHaveTextContent('Beetle Design is not answering');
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
    const session = { csrf: 'c'.repeat(43), expiresAt: '2026-12-14T08:00:00Z', access: 'local' };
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

  it('asks a browser on a network installation for its pairing code, and shows a wrong code', async () => {
    const session = { csrf: 'c'.repeat(43), expiresAt: '2026-12-14T08:00:00Z', access: 'network' };
    const unpaired = () => json({ error: 'pairing_required', message: 'Pair this browser.' }, 401);
    const fetch = mockApi({
      'GET /api/v1/projects': [unpaired, empty],
      'GET /api/v1/activity': [unpaired, noActivity],
      'POST /api/v1/session': [
        () => json({ error: 'pairing_invalid', message: 'That pairing code is wrong, used or expired.' }, 403),
        () => json(session, 201),
      ],
    });
    renderHome();
    const input = await screen.findByLabelText('Pairing code');
    expect(screen.queryByText('Beetle Design is not answering')).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'ABCDE-FGHJK-MNPQR' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pair' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('wrong, used or expired');
    fireEvent.click(screen.getByRole('button', { name: 'Pair' }));
    expect(await screen.findByRole('heading', { name: /Review every screen/ })).toBeInTheDocument();
    const posts = fetch.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(JSON.parse(posts[1]?.[1]?.body as string)).toEqual({
      pairingCode: 'ABCDE-FGHJK-MNPQR',
    });
  });

  it('links to the user docs that ship with the installation', async () => {
    mockApi({ 'GET /api/v1/projects': empty, 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs/');
  });
});
