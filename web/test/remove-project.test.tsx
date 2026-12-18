// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { json, mockApi, noActivity, renderHome } from './helpers.js';

const summary = {
  cases: 2,
  shots: 3,
  skins: 1,
  viewports: 2,
  boards: 0,
  scannedShots: 3,
  findings: 0,
  missingShots: 0,
};
const project = (id: string, name: string) => ({
  id,
  name,
  createdAt: '2026-12-13T04:30:00Z',
  latest: {
    id: 'a'.repeat(32),
    label: 'r1',
    createdAt: '2026-12-13T05:00:00Z',
    summary,
    review: { approved: 0, changes: 0, openComments: 0 },
  },
});
const shop = project('shop-app', 'Shop app');
const docs = project('docs-site', 'Docs site');
const session = {
  csrf: 'c'.repeat(43),
  expiresAt: '2026-12-14T08:00:00Z',
  access: 'local',
  role: 'owner',
  account: { kind: 'local', name: 'Owner', email: null, provider: null },
};

async function openDialog(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Remove ${name}` }));
  return screen.getByRole('dialog', { name: `Remove ${name}?` });
}

describe('removing a project from Home', () => {
  it('asks first, naming the project and what goes; Escape cancels and focus returns', async () => {
    mockApi({ 'GET /api/v1/projects': () => json({ projects: [shop, docs] }), 'GET /api/v1/activity': noActivity });
    renderHome();
    const dialog = await openDialog('Shop app');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/deletes the project Shop app .*every revision, its review/);
    expect(dialog).toHaveTextContent('Screenshots and thumbnails that no other project uses are deleted too.');
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    const confirm = within(dialog).getByRole('button', { name: 'Remove project' });
    expect(cancel).toHaveFocus();

    // Tab and Shift+Tab stay inside the dialog.
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();
    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(cancel).toHaveFocus();

    fireEvent.keyDown(cancel, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove Shop app' })).toHaveFocus());
    expect(screen.getByText('Shop app')).toBeInTheDocument();
  });

  it('removes with the CSRF token, lists again and moves focus to the list heading', async () => {
    const fetch = mockApi({
      'GET /api/v1/projects': [() => json({ projects: [shop, docs] }), () => json({ projects: [docs] })],
      'GET /api/v1/activity': noActivity,
      'GET /api/v1/session': () => json(session),
      'DELETE /api/v1/projects/shop-app': () => json(null, 204),
    });
    renderHome();
    const dialog = await openDialog('Shop app');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove project' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const call = fetch.mock.calls.find(([, init]) => init?.method === 'DELETE');
    expect(call?.[1]?.headers).toMatchObject({ 'x-csrf-token': session.csrf });
    expect(screen.queryByText('Shop app')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Projects' })).toHaveFocus());
  });

  it('keeps the dialog open with the reason when an upload for the project is open', async () => {
    const message = 'An upload for this project is open or being checked; remove the project once it ends.';
    mockApi({
      'GET /api/v1/projects': () => json({ projects: [shop, docs] }),
      'GET /api/v1/activity': noActivity,
      'GET /api/v1/session': () => json(session),
      'DELETE /api/v1/projects/shop-app': () => json({ error: 'project_busy', message }, 409),
    });
    renderHome();
    const dialog = await openDialog('Shop app');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove project' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove Shop app' })).toHaveFocus());
  });

  it('says a removed sample is not added back', async () => {
    mockApi({
      'GET /api/v1/projects': () => json({ projects: [shop, project('_sample', 'Sample: Mossy')] }),
      'GET /api/v1/activity': noActivity,
    });
    renderHome();
    const dialog = await openDialog('Sample: Mossy');
    expect(dialog).toHaveTextContent('setup does not add the sample back');
  });

  it('treats a project of the owner’s called sample as any other project', async () => {
    mockApi({
      'GET /api/v1/projects': () => json({ projects: [shop, project('sample', 'Sample')] }),
      'GET /api/v1/activity': noActivity,
    });
    renderHome();
    const dialog = await openDialog('Sample');
    expect(dialog).toHaveTextContent('Push the bundle again to bring it back as a new project.');
  });

  it('after removing the last example, the section goes and focus is on the Projects heading', async () => {
    mockApi({
      'GET /api/v1/projects': [
        () => json({ projects: [shop, project('_sample', 'Sample: Mossy')] }),
        () => json({ projects: [shop] }),
      ],
      'GET /api/v1/activity': noActivity,
      'GET /api/v1/session': () => json(session),
      'DELETE /api/v1/projects/_sample': () => json(null, 204),
    });
    renderHome();
    const dialog = await openDialog('Sample: Mossy');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove project' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: 'Examples' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Projects' })).toHaveFocus();
  });
});
