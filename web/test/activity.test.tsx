// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { ofBytes } from '../src/features/home/UploadRow.js';
import { json, mockApi, noActivity, renderHome } from './helpers.js';

const summary = {
  cases: 2,
  shots: 3,
  skins: 1,
  viewports: 2,
  boards: 0,
  scannedShots: 0,
  findings: 0,
  missingShots: 0,
};
const project = {
  id: 'sample-app',
  name: 'Sample App',
  createdAt: '2026-12-13T04:30:00Z',
  latest: {
    id: 'a'.repeat(32),
    label: 'r1',
    createdAt: '2026-12-13T05:00:00Z',
    summary,
    review: { approved: 0, changes: 0, openComments: 0 },
  },
};
const projects = () => json({ projects: [project] });
const session = {
  csrf: 'c'.repeat(43),
  expiresAt: '2026-12-14T08:00:00Z',
  access: 'local',
  role: 'owner',
  account: { kind: 'local', name: 'Owner', email: null, provider: null },
};

const id = (n: number) => String(n).repeat(32);
const refused = {
  id: id(1),
  state: 'refused',
  createdAt: '2026-12-13T06:00:00Z',
  project: null,
  product: { name: 'Billing portal', revision: 'release-3.2' },
  files: { received: 4, total: 4 },
  bytes: { received: 4000, total: 4000 },
  reason: 'manifest.json breaks the schema: /shots/0 must have width; /cases/1 must have title',
};
const receiving = {
  id: id(2),
  state: 'open',
  createdAt: '2026-12-13T06:10:00Z',
  project: 'docs-site',
  product: null,
  files: { received: 212, total: 380 },
  bytes: { received: 41_000_000, total: 72_000_000 },
};
const checking = {
  id: id(3),
  state: 'checking',
  createdAt: '2026-12-13T06:20:00Z',
  project: null,
  product: { name: 'Admin', revision: 'abc123' },
  files: { received: 10, total: 10 },
  bytes: { received: 900, total: 900 },
  images: { checked: 3, total: 9 },
};

const sha = (c: string) => c.repeat(64);
const manifest = {
  version: 1,
  product: { name: 'Sample App', revision: 'r1', generatedAt: '2026-12-13T10:00:00Z', generator: 'fixture' },
  skins: [{ id: 'scarab', label: 'Scarab' }],
  viewports: [
    { id: 'desktop', label: 'Desktop', width: 1440 },
    { id: 'phone', label: 'Phone', width: 390 },
  ],
  cases: [
    { id: 'home', section: 'Home', title: 'Home', status: 'captured', expectedViewports: ['desktop'] },
    { id: 'settings', section: 'Settings', title: 'Settings', status: 'captured', expectedViewports: ['desktop'] },
  ],
  shots: [
    {
      id: 's1',
      case: 'home',
      variant: '',
      skin: 'scarab',
      viewport: 'desktop',
      file: 'a.png',
      width: 16,
      height: 10,
      sha256: sha('1'),
    },
    {
      id: 's2',
      case: 'home',
      variant: '',
      skin: 'scarab',
      viewport: 'phone',
      file: 'b.png',
      width: 8,
      height: 12,
      sha256: sha('2'),
    },
    {
      id: 's3',
      case: 'settings',
      variant: '',
      skin: 'scarab',
      viewport: 'desktop',
      file: 'c.png',
      width: 16,
      height: 10,
      sha256: sha('3'),
    },
  ],
  scans: [],
  findings: [],
  boards: [],
};
const image = (thumb: string) => ({ width: 16, height: 10, thumbnail: { sha256: sha(thumb), width: 16, height: 10 } });
const revision = () =>
  json({
    project: { id: project.id, name: project.name },
    revision: { id: project.latest.id, label: 'r1', createdAt: project.latest.createdAt, summary },
    manifest,
    files: { 'a.png': sha('1'), 'b.png': sha('2'), 'c.png': sha('3') },
    images: { [sha('1')]: image('a'), [sha('2')]: image('b'), [sha('3')]: image('c') },
  });

describe('Home activity', () => {
  it('lists a refused upload with its reason, Details and Remove, and uploads in progress with real counts', async () => {
    mockApi({
      'GET /api/v1/projects': projects,
      'GET /api/v1/activity': () => json({ uploads: [refused, receiving, checking], total: 3 }),
      [`GET /api/v1/projects/sample-app/revisions/latest`]: revision,
    });
    renderHome();
    const uploads = within(await screen.findByRole('region', { name: 'Uploads' }));
    expect(uploads.getByText('Billing portal')).toBeInTheDocument();
    expect(uploads.getByText(/breaks the schema/)).toBeInTheDocument();
    expect(uploads.getByText('Uploading: 41 of 72 MB, 212 of 380 files')).toBeInTheDocument();
    expect(uploads.getByText('Thumbnails are made when the upload is sealed')).toBeInTheDocument();
    expect(uploads.getByText(/Revision release-3\.2 · started/)).toBeInTheDocument();
    expect(uploads.getByText('docs-site')).toBeInTheDocument();
    expect(uploads.getByText('Checking images and making thumbnails: 3 of 9')).toBeInTheDocument();
    // Only a refused upload can be removed; an open one expires after 24 hours.
    expect(uploads.getAllByRole('button', { name: /^Remove/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      'Remove Billing portal',
    ]);

    expect(uploads.getByRole('link', { name: 'Details of Billing portal' })).toHaveAttribute(
      'href',
      `/uploads/${refused.id}`,
    );
  });

  it('shows a refused upload on its own page, with what was recorded and the way back', async () => {
    let gone = false;
    mockApi({
      'GET /api/v1/projects': projects,
      'GET /api/v1/activity': () => json(gone ? { uploads: [], total: 0 } : { uploads: [refused], total: 1 }),
      'GET /api/v1/session': () => json(session),
      [`DELETE /api/v1/activity/uploads/${refused.id}`]: () => {
        gone = true;
        return json(null, 204);
      },
      [`GET /api/v1/projects/sample-app/revisions/latest`]: revision,
    });
    const router = createMemoryRouter(routes, { initialEntries: [`/uploads/${refused.id}`] });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'This bundle was refused' })).toBeInTheDocument();
    const facts = document.querySelector('main dl') as HTMLElement;
    expect([...facts.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual(['Project', 'Started', 'Reason']);
    expect([...facts.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual([
      'Billing portal, revision release-3.2',
      expect.any(String),
      'manifest.json breaks the schema: /shots/0 must have width',
      '/cases/1 must have title',
    ]);
    expect(screen.getByRole('link', { name: 'Back to projects' })).toHaveAttribute('href', '/');
    fireEvent.click(screen.getByRole('button', { name: 'Remove this upload' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('removes an upload with the session’s CSRF token and lists again', async () => {
    let gone = false;
    const fetch = mockApi({
      'GET /api/v1/projects': projects,
      'GET /api/v1/activity': () => json(gone ? { uploads: [], total: 0 } : { uploads: [refused], total: 1 }),
      'GET /api/v1/session': () => json(session),
      [`DELETE /api/v1/activity/uploads/${refused.id}`]: () => {
        gone = true;
        return json(null, 204);
      },
      [`GET /api/v1/projects/sample-app/revisions/latest`]: revision,
    });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Billing portal' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Uploads' })).not.toBeInTheDocument());
    const call = fetch.mock.calls.find(([, init]) => init?.method === 'DELETE');
    expect(call?.[1]?.headers).toMatchObject({ 'x-csrf-token': session.csrf });
  });

  it('says why a removal failed and keeps the upload listed', async () => {
    mockApi({
      'GET /api/v1/projects': projects,
      'GET /api/v1/activity': () => json({ uploads: [refused], total: 1 }),
      'GET /api/v1/session': () => json(session),
      [`DELETE /api/v1/activity/uploads/${refused.id}`]: () =>
        json({ error: 'csrf_invalid', message: 'Reload the page and try again.' }, 403),
      [`GET /api/v1/projects/sample-app/revisions/latest`]: revision,
    });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Billing portal' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Reload the page and try again.');
    expect(screen.getByText('Billing portal')).toBeInTheDocument();
  });

  it('shows a refused first push above the first-run card', async () => {
    mockApi({
      'GET /api/v1/projects': () => json({ projects: [] }),
      'GET /api/v1/activity': () => json({ uploads: [refused], total: 1 }),
    });
    renderHome();
    expect(await screen.findByText('Billing portal')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Review every screen/ })).toBeInTheDocument();
  });

  it('shows three thumbnails from the latest revision, one per case, then an empty slot', async () => {
    mockApi({
      'GET /api/v1/projects': projects,
      'GET /api/v1/activity': noActivity,
      [`GET /api/v1/projects/sample-app/revisions/latest`]: revision,
    });
    renderHome();
    const home = await screen.findByRole('img', { name: 'Home, Desktop' });
    expect(home).toHaveAttribute('src', `/api/v1/blobs/${sha('a')}`);
    const settings = screen.getByRole('img', { name: 'Settings, Desktop' });
    expect(settings).toHaveAttribute('src', `/api/v1/blobs/${sha('c')}`);
    // The other image is the review progress bar.
    expect(screen.getAllByRole('img').filter((e) => e.tagName === 'IMG')).toHaveLength(2);
    fireEvent.error(settings);
    expect(await screen.findByText('Image could not be read')).toBeInTheDocument();
  });

  it('explains how to push from Add project, and Escape closes it back to the button', async () => {
    mockApi({
      'GET /api/v1/projects': projects,
      'GET /api/v1/activity': noActivity,
      [`GET /api/v1/projects/sample-app/revisions/latest`]: revision,
    });
    renderHome();
    const add = await screen.findByRole('button', { name: 'Add project' });
    fireEvent.click(add);
    const panel = await screen.findByRole('dialog', { name: 'Add project' });
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(within(panel).getByRole('button', { name: 'Close' })).toHaveFocus();
    // The page behind is inert while the dialog is open.
    expect(add.closest('[inert]')).not.toBeNull();
    expect(within(panel).getByRole('button', { name: 'Manage push token' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Upload API' })).toBeInTheDocument();
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Add project' })).not.toBeInTheDocument();
    expect(add.closest('[inert]')).toBeNull();
    await waitFor(() => expect(add).toHaveFocus());
  });

  it('writes byte counts in the unit the total needs', () => {
    expect(ofBytes(41_000_000, 72_000_000)).toBe('41 of 72 MB');
    expect(ofBytes(500, 4_200)).toBe('0.5 of 4.2 KB');
    expect(ofBytes(1_500_000_000, 2_000_000_000)).toBe('1.5 of 2 GB');
  });
});
