// @vitest-environment jsdom
/* Examples on Home: the shipped sample under its own section below Projects, its id `_sample`, and
   the not-found page that points an old `/projects/sample` link to it. */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { json, mockApi, noActivity, renderHome, resetStorage, type Handler } from './helpers.js';

const summary = {
  cases: 6,
  shots: 16,
  skins: 2,
  viewports: 2,
  boards: 2,
  scannedShots: 11,
  findings: 2,
  missingShots: 5,
};
const latest = {
  id: 'a'.repeat(32),
  label: 'sample-1',
  createdAt: '2026-12-13T05:00:00Z',
  summary,
  review: { approved: 0, changes: 0, openComments: 0 },
};
const sample = { id: '_sample', name: 'Sample: Mossy', createdAt: '2026-12-13T05:00:00Z', latest };
const own = { ...sample, id: 'scarab-app', name: 'Scarab app', latest: { ...latest, label: 'abc123' } };
/** A project of the owner's that happens to be called `sample`: an ordinary project. */
const named = { ...own, id: 'sample', name: 'Sample' };
const listing =
  (...projects: unknown[]) =>
  () =>
    json({ projects });
const asViewer = () =>
  json({
    csrf: 'c'.repeat(43),
    expiresAt: '2026-12-17T17:12:00Z',
    access: 'network',
    role: 'viewer',
    account: { kind: 'viewer', name: 'Lena K.', email: 'lena@example.org', provider: 'identity.example.com' },
  });

const examples = () => screen.getByRole('region', { name: 'Examples' });
const projectsSection = () => screen.getByRole('region', { name: 'Projects' });

function open(path: string, api: Record<string, Handler>) {
  mockApi(api);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  );
}

beforeEach(resetStorage);

describe('Examples on Home', () => {
  it('lists the sample under Examples, below Projects, and leaves it out of the Projects count', async () => {
    mockApi({ 'GET /api/v1/projects': listing(sample, own, named), 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('heading', { level: 2, name: 'Examples' })).toBeInTheDocument();
    expect(within(projectsSection()).getByText('2 on this installation')).toBeInTheDocument();
    expect(within(projectsSection()).queryByText('Sample: Mossy')).not.toBeInTheDocument();
    expect(within(projectsSection()).getByRole('link', { name: 'Sample' })).toHaveAttribute(
      'href',
      '/projects/sample/review',
    );
    const section = examples();
    expect(within(section).getByText('1 example')).toBeInTheDocument();
    expect(section).toHaveTextContent(
      'Shipped with Beetle Design, to learn the viewer. Not one of your projects: pushes never land here, and once removed it does not come back.',
    );
    expect(within(section).getByRole('link', { name: 'Sample: Mossy' })).toHaveAttribute(
      'href',
      '/projects/_sample/review',
    );
    expect(within(section).getByRole('button', { name: 'Remove Sample: Mossy' })).toBeInTheDocument();
    // Projects come first in the page, then Examples.
    expect(projectsSection().compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a fresh installation: the first-run card with two ways, then Examples', async () => {
    mockApi({ 'GET /api/v1/projects': listing(sample), 'GET /api/v1/activity': noActivity });
    renderHome();
    const card = await screen.findByRole('region', { name: 'Review every screen before it is built.' });
    expect(
      within(card)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(['Push from a project', 'Upload screenshots']);
    expect(screen.queryByText('Try the sample')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Projects' })).not.toBeInTheDocument();
    expect(within(examples()).getByRole('link', { name: 'Sample: Mossy' })).toHaveAttribute(
      'href',
      '/projects/_sample/review',
    );
  });

  it('shows no Examples section once the sample is removed or off', async () => {
    mockApi({ 'GET /api/v1/projects': listing(own), 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('link', { name: 'Scarab app' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Examples' })).not.toBeInTheDocument();
  });

  it('Add project offers the two ways only: the sample is not a way to add a project', async () => {
    mockApi({ 'GET /api/v1/projects': listing(own, sample), 'GET /api/v1/activity': noActivity });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Add project' }));
    const panel = await screen.findByRole('dialog', { name: 'Add project' });
    expect(
      within(panel)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Push from a project', 'Upload screenshots']);
    expect(within(panel).queryByText('Open the sample')).not.toBeInTheDocument();
  });

  it('a Viewer sees Examples read only, without Remove', async () => {
    open('/', { 'GET /api/v1/session': asViewer, 'GET /api/v1/projects': listing(own, sample) });
    expect(await screen.findByRole('heading', { level: 2, name: 'Examples' })).toBeInTheDocument();
    const section = examples();
    expect(section).toHaveTextContent(
      'Shipped with Beetle Design, to learn the viewer. Not one of this installation’s projects.',
    );
    expect(within(section).getByRole('link', { name: 'Sample: Mossy' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
    expect(within(projectsSection()).getByText('1 on this installation')).toBeInTheDocument();
  });
});

describe('an old link to project sample', () => {
  const unknown = () => json({ error: 'revision_not_found', message: 'No such project or revision.' }, 404);

  it('links to the example once the sample has moved, keeping the rest of the link', async () => {
    open('/projects/sample/review?case=inbox&comment=c-1', {
      'GET /api/v1/projects/sample/revisions/latest': unknown,
      'GET /api/v1/projects': listing(sample, own),
    });
    expect(await screen.findByText('Nothing to review')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'open it in Examples' })).toHaveAttribute(
      'href',
      '/projects/_sample/review?case=inbox&comment=c-1',
    );
  });

  it('says nothing of Examples when the example is not installed', async () => {
    open('/projects/sample/review', {
      'GET /api/v1/projects/sample/revisions/latest': unknown,
      'GET /api/v1/projects': listing(own),
    });
    expect(await screen.findByText('Nothing to review')).toBeInTheDocument();
    expect(screen.queryByText(/under Examples/)).not.toBeInTheDocument();
  });

  it('opens a project of the owner’s called sample as any other', async () => {
    open('/projects/other/review', {
      'GET /api/v1/projects/other/revisions/latest': unknown,
      'GET /api/v1/projects': listing(sample),
    });
    expect(await screen.findByText('Nothing to review')).toBeInTheDocument();
    expect(screen.queryByText(/under Examples/)).not.toBeInTheDocument();
  });
});
