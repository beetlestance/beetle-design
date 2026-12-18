// @vitest-environment jsdom
/* Upload screenshots with a bundle on Home (decision 017): pick or drop a .zip, the page checks it, sends it with the
   session's CSRF token, and says how it ended in a sentence. */
import { createHash } from 'node:crypto';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { json, mockApi, noActivity, renderHome, type Handler } from './helpers.js';
import { bytes, zip } from './zip-builder.js';

const id = 'c'.repeat(32);
const csrf = 'k'.repeat(43);
const shot = new Uint8Array(3000).map((_, i) => (i * 31) % 255);
const sha = createHash('sha256').update(shot).digest('hex');
const archive = zip([
  { name: 'manifest.json', data: bytes('{"product":{"name":"Scarab"}}') },
  { name: 'shots/a.png', data: shot, method: 0 },
]);
const zipFile = (data: Uint8Array = archive) => new File([data as Uint8Array<ArrayBuffer>], 'scarab.zip');
const summary = {
  cases: 1,
  shots: 1,
  skins: 1,
  viewports: 1,
  boards: 0,
  scannedShots: 0,
  findings: 0,
  missingShots: 0,
};
const sealed = {
  id,
  state: 'sealed',
  project: { id: 'scarab', name: 'Scarab' },
  revision: { id: 'd'.repeat(32), label: 'r7', createdAt: '2026-12-13T05:00:00Z', summary },
};

function api(seal: Handler) {
  const writes: { key: string; csrf: string | undefined }[] = [];
  const recording =
    (key: string, answer: Handler): Handler =>
    (init) => {
      writes.push({ key, csrf: new Headers(init.headers).get('x-csrf-token') ?? undefined });
      return answer(init);
    };
  const spy = mockApi({
    'GET /api/v1/projects': () => json({ projects: [] }),
    'GET /api/v1/activity': noActivity,
    'GET /api/v1/session': () =>
      json({
        csrf,
        expiresAt: '2026-12-13T13:00:00Z',
        access: 'local',
        role: 'owner',
        account: { kind: 'local', name: 'Owner', email: null, provider: null },
      }),
    'POST /api/v1/uploads': recording('start', () => json({ id, missing: [sha], chunkSize: 8 * 1024 * 1024 }, 201)),
    [`PUT /api/v1/uploads/${id}/blobs/${sha}?offset=0`]: recording('chunk', () =>
      json({ sha256: sha, offset: shot.length, size: shot.length, complete: true }),
    ),
    [`POST /api/v1/uploads/${id}/seal`]: recording('seal', seal),
    [`GET /api/v1/uploads/${id}`]: () => json(sealed),
  });
  return { spy, writes };
}

async function choose(file: File) {
  const card = await screen.findByRole('region', { name: 'Review every screen before it is built.' });
  expect(within(card).getByRole('heading', { name: 'Upload screenshots' })).toBeInTheDocument();
  fireEvent.change(within(card).getByLabelText('Screenshots .zip file'), { target: { files: [file] } });
  return card;
}

describe('Upload screenshots: a bundle', () => {
  it('reads, sends and seals a .zip with the CSRF token, then links to the new revision', async () => {
    const { writes } = api(() => json({ id, state: 'checking', images: { checked: 0, total: 1 } }, 202));
    renderHome();
    await choose(zipFile());
    const link = await screen.findByRole('link', { name: 'Open it' }, { timeout: 3000 });
    expect(link).toHaveAttribute('href', '/projects/scarab/review');
    expect(screen.getByRole('status')).toHaveTextContent('Published Scarab, revision r7.');
    expect(writes).toEqual(['start', 'chunk', 'seal'].map((key) => ({ key, csrf })));
  });

  it('says why the installation refused the bundle', async () => {
    api(() => json({ error: 'bundle_refused', message: 'Shot a names shots/b.png, which was not sent.' }, 422));
    renderHome();
    await choose(zipFile());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'scarab.zip was not uploaded. Shot a names shots/b.png, which was not sent.',
    );
  });

  it('refuses a hostile archive in the page, before anything is sent', async () => {
    const { writes } = api(() => json(sealed, 202));
    renderHome();
    await choose(zipFile(zip([{ name: '../manifest.json', data: bytes('{}') }])));
    expect(await screen.findByRole('alert')).toHaveTextContent('“../manifest.json” is refused');
    expect(writes).toEqual([]);
  });

  it('takes a dropped file, and refuses several at once', async () => {
    api(() => json(sealed, 202));
    renderHome();
    const card = await screen.findByRole('region', { name: 'Review every screen before it is built.' });
    const zone = within(card).getByRole('heading', { name: 'Upload screenshots' }).parentElement as HTMLElement;
    fireEvent.drop(zone, { dataTransfer: { files: [zipFile(), zipFile()] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose one .zip file at a time.');
    fireEvent.drop(zone, { dataTransfer: { files: [zipFile()] } });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Published Scarab, revision r7.'));
  });

  it('is one of the ways in Add project', async () => {
    const own = { id: 'own', name: 'Own', createdAt: '2026-12-13T05:00:00Z', latest: null };
    mockApi({ 'GET /api/v1/projects': () => json({ projects: [own] }), 'GET /api/v1/activity': noActivity });
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Add project' }));
    const panel = await screen.findByRole('dialog', { name: 'Add project' });
    expect(within(panel).getByRole('button', { name: 'Drop a .zip here, or choose a file' })).toBeEnabled();
  });
});
