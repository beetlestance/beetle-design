// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { json, mockApi, noActivity, renderHome } from './helpers.js';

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
const sample = { id: 'sample', name: 'Sample: Mossy', createdAt: '2026-12-13T05:00:00Z', latest };
const own = { ...sample, id: 'scarab-app', name: 'Scarab app', latest: { ...latest, label: 'abc123' } };
const listing =
  (...projects: unknown[]) =>
  () =>
    json({ projects });

describe('Open the sample', () => {
  it('keeps the first-run card on a new installation, with the sample to open and listed below', async () => {
    mockApi({ 'GET /api/v1/projects': listing(sample), 'GET /api/v1/activity': noActivity });
    renderHome();
    const card = await screen.findByRole('region', { name: 'Review every screen before it is built.' });
    expect(within(card).getByRole('link', { name: 'Open the sample' })).toHaveAttribute(
      'href',
      '/projects/sample/review',
    );
    expect(screen.getByRole('link', { name: 'Sample: Mossy' })).toHaveAttribute('href', '/projects/sample/review');
  });

  it('is not offered when the sample is off or gone', async () => {
    mockApi({ 'GET /api/v1/projects': listing(), 'GET /api/v1/activity': noActivity });
    renderHome();
    expect(await screen.findByRole('heading', { name: /Review every screen/ })).toBeInTheDocument();
    expect(screen.queryByText('Open the sample')).not.toBeInTheDocument();
  });

  it('is one of the ways in Add project once there is a project of one’s own', async () => {
    mockApi({ 'GET /api/v1/projects': listing(own, sample), 'GET /api/v1/activity': noActivity });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Add project' }));
    const panel = await screen.findByRole('dialog', { name: 'Add project' });
    expect(within(panel).getByRole('heading', { level: 3, name: 'Try the sample' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Open the sample' })).toHaveAttribute(
      'href',
      '/projects/sample/review',
    );
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
  });

  it('is left out of Add project without the sample', async () => {
    mockApi({ 'GET /api/v1/projects': listing(own), 'GET /api/v1/activity': noActivity });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Add project' }));
    const panel = await screen.findByRole('dialog', { name: 'Add project' });
    expect(within(panel).queryByText('Open the sample')).not.toBeInTheDocument();
  });
});
