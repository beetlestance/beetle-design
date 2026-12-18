// @vitest-environment jsdom
/* Upload screenshots with Playwright output: the dialog asks for the project and revision,
   Check sends the archive once as a kept dry run, Import publishes that check by id. Anything
   that is neither a bundle nor Playwright output is refused in the page, with nothing sent. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { json, mockApi, noActivity, renderHome, type Handler } from './helpers.js';
import { bytes, zip } from './zip-builder.js';

const csrf = 'k'.repeat(43);
const stagedId = 'f'.repeat(32);
const uploadId = 'c'.repeat(32);
const png = new Uint8Array(400).map((_, i) => (i * 7) % 255);
const playwright = zip([{ name: 'visual-dist/tests/home.spec.ts-snapshots/home-chromium-linux.png', data: png }]);
const file = (data: Uint8Array, name = 'visual-dist.zip') => new File([data as Uint8Array<ArrayBuffer>], name);
const checkPath = (revision: string, project = 'visual-dist') =>
  `POST /api/v1/imports/playwright?project=${project}&revision=${revision}&dryRun=true&keep=true`;
const checked = {
  dryRun: true,
  archive: { size: playwright.length, sha256: 'e'.repeat(64) },
  bundle: { product: { name: 'visual-dist', revision: 'r1' }, cases: 2, shots: 3, boards: 0, files: 4, bytes: 900 },
  notes: ['No case list: titles and sections come from the test names and spec files.'],
  staged: { id: stagedId, expiresAt: '2026-12-18T05:45:00.000Z' },
};
const summary = {
  cases: 2,
  shots: 3,
  skins: 1,
  viewports: 1,
  boards: 0,
  scannedShots: 0,
  findings: 0,
  missingShots: 0,
};
const sealed = {
  id: uploadId,
  state: 'sealed',
  project: { id: 'visual-dist', name: 'visual-dist' },
  revision: { id: 'd'.repeat(32), label: 'r1', createdAt: '2026-12-18T05:31:00Z', summary },
};
const session =
  (role = 'owner') =>
  () =>
    json({
      csrf,
      expiresAt: '2026-12-18T13:00:00Z',
      access: 'local',
      role,
      account: { kind: 'local', name: 'Owner', email: null, provider: null },
    });

function api(routes: Record<string, Handler> = {}) {
  const sent: { key: string; csrf: string | null; body: unknown }[] = [];
  const record =
    (key: string, answer: Handler): Handler =>
    (init) => {
      sent.push({ key, csrf: new Headers(init.headers).get('x-csrf-token'), body: init.body });
      return answer(init);
    };
  const recorded = Object.fromEntries(Object.entries(routes).map(([key, answer]) => [key, record(key, answer)]));
  mockApi({
    'GET /api/v1/projects': () => json({ projects: [] }),
    'GET /api/v1/activity': noActivity,
    'GET /api/v1/session': session(),
    [`GET /api/v1/uploads/${uploadId}`]: () => json(sealed),
    ...recorded,
  });
  return sent;
}

async function choose(data: Uint8Array, name?: string) {
  const card = await screen.findByRole('region', { name: 'Review every screen before it is built.' });
  fireEvent.change(within(card).getByLabelText('Screenshots .zip file'), { target: { files: [file(data, name)] } });
}

const dialog = (name: string) => screen.findByRole('dialog', { name });
const setRevision = (panel: HTMLElement, value: string) =>
  fireEvent.change(within(panel).getByLabelText('Revision'), { target: { value } });

describe('Upload screenshots: Playwright output', () => {
  it('asks first, checks once, then imports the kept check without sending the archive again', async () => {
    const sent = api({
      [checkPath('r1')]: () => json(checked),
      [`POST /api/v1/imports/staged/${stagedId}`]: () =>
        json({ ...checked, dryRun: false, staged: undefined, upload: { id: uploadId, state: 'checking' } }, 202),
    });
    renderHome();
    await choose(playwright);
    const panel = await dialog('Import Playwright output');
    expect(within(panel).getByText('visual-dist.zip')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Project')).toHaveValue('visual-dist');
    expect(within(panel).getByLabelText('Project')).toHaveFocus();
    expect((within(panel).getByLabelText('Revision') as HTMLInputElement).value).toMatch(/^import-\d{8}T\d{6}Z$/);
    expect(sent).toEqual([]);

    setRevision(panel, 'r1');
    fireEvent.click(within(panel).getByRole('button', { name: 'Check' }));
    expect(await within(panel).findByText('2 cases · 3 shots')).toBeInTheDocument();
    expect(within(panel).getByText(checked.notes[0] as string)).toBeInTheDocument();
    expect(panel.querySelector('.im-under')).toHaveTextContent(
      /^Checked at .+; importing does not send the file again\.$/,
    );
    fireEvent.click(within(panel).getByRole('button', { name: 'Import' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Published visual-dist, revision r1.'));
    expect(sent.map((s) => [s.key, s.csrf])).toEqual([
      [checkPath('r1'), csrf],
      [`POST /api/v1/imports/staged/${stagedId}`, csrf],
    ]);
    expect(sent[0]?.body).toBeInstanceOf(File);
    expect(sent[1]?.body).toBeUndefined();
  });

  it('keeps the fields editable after Check, and a change needs a new Check', async () => {
    const sent = api({ [checkPath('r1')]: () => json(checked), [checkPath('r2')]: () => json(checked) });
    renderHome();
    await choose(playwright);
    const panel = await dialog('Import Playwright output');
    setRevision(panel, 'r1');
    fireEvent.click(within(panel).getByRole('button', { name: 'Check' }));
    await within(panel).findByRole('button', { name: 'Import' });
    setRevision(panel, 'r2');
    expect(within(panel).queryByText('2 cases · 3 shots')).not.toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Check' }));
    await within(panel).findByRole('button', { name: 'Import' });
    expect(sent.map((s) => s.key)).toEqual([checkPath('r1'), checkPath('r2')]);
  });

  it('keeps the dialog open with the sentence when the check or the import is refused', async () => {
    const refused = { error: 'bundle_refused', message: 'No PNG screenshots in snapshot folders.' };
    const gone = {
      error: 'staged_import_gone',
      message: 'This check has expired or was already imported; check the archive again.',
    };
    api({
      [checkPath('bad')]: () => json(refused, 422),
      [checkPath('r1')]: () => json(checked),
      [`POST /api/v1/imports/staged/${stagedId}`]: () => json(gone, 410),
    });
    renderHome();
    await choose(playwright);
    const panel = await dialog('Import Playwright output');
    setRevision(panel, 'bad');
    fireEvent.click(within(panel).getByRole('button', { name: 'Check' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent(refused.message);
    setRevision(panel, 'r1');
    fireEvent.click(within(panel).getByRole('button', { name: 'Check' }));
    fireEvent.click(await within(panel).findByRole('button', { name: 'Import' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent(gone.message);
    expect(within(panel).getByRole('button', { name: 'Check' })).toBeEnabled();
    expect(screen.getByRole('dialog', { name: 'Import Playwright output' })).toBeInTheDocument();
  });

  it('says which field is wrong before anything is sent', async () => {
    const sent = api();
    renderHome();
    await choose(playwright);
    const panel = await dialog('Import Playwright output');
    fireEvent.change(within(panel).getByLabelText('Project'), { target: { value: 'my project' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Check' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent(/^The project must be/);
    expect(sent).toEqual([]);
  });

  it('refuses an archive that is neither, with nothing sent, and Close closes it', async () => {
    const sent = api();
    renderHome();
    await choose(zip([{ name: 'backup/readme.txt', data: bytes('hello') }]), 'screens-backup.zip');
    const panel = await dialog('Cannot import this archive');
    expect(within(panel).getByText('screens-backup.zip')).toBeInTheDocument();
    expect(within(panel).getByRole('alert')).toHaveTextContent(
      'This archive is not a Beetle Design bundle or Playwright output: it has no manifest.json, no report.json and no *-snapshots folders.',
    );
    // The × in the head is also named Close; this is the text button at the foot.
    const close = within(panel).getByText('Close', { selector: 'button' });
    expect(close).toHaveFocus();
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([]);
  });

  it('replaces Add project, and Escape returns focus to Add project', async () => {
    const own = { id: 'own', name: 'Own', createdAt: '2026-12-13T05:00:00Z', latest: null };
    api({ 'GET /api/v1/projects': () => json({ projects: [own] }) });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Add project' }));
    const add = await dialog('Add project');
    fireEvent.change(within(add).getByLabelText('Screenshots .zip file'), { target: { files: [file(playwright)] } });
    const panel = await dialog('Import Playwright output');
    expect(screen.queryByRole('dialog', { name: 'Add project' })).not.toBeInTheDocument();
    fireEvent.keyDown(panel, { key: 'Escape' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add project' })).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is never shown to a Viewer', async () => {
    mockApi({
      'GET /api/v1/projects': () => json({ projects: [] }),
      'GET /api/v1/session': session('viewer'),
    });
    renderHome();
    expect(await screen.findByText(/read only/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Upload screenshots' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Screenshots .zip file')).not.toBeInTheDocument();
  });
});
