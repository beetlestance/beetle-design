/* One script of store calls whose answers SQLite and PostgreSQL must give identically: run it on
   both and compare (postgres-integration.test.ts). Covers the queries each adapter writes in its
   own dialect: account filters, activity counts, pages, images, outcomes and the allow-list. */
import type { DataStores } from '../src/bootstrap/stores.js';
import type { NewSession } from '../src/ports/sessions.js';

const at = (minute: number) => `2026-12-17T09:${String(minute).padStart(2, '0')}:00.000Z`;
const hash = (c: string) => c.repeat(64);

const session = (id: string, account: string, role: 'owner' | 'viewer', minute: number): NewSession => ({
  id,
  tokenHash: hash(id),
  createdAt: at(minute),
  expiresAt: at(50 + minute),
  account,
  role,
  browser: 'Firefox on Linux',
  address: '192.0.2.1',
});

async function sessions(s: DataStores) {
  await s.sessions.create(session('a', 'local', 'owner', 1));
  await s.sessions.create(session('b', 'user:0123456789abcdef', 'owner', 2));
  await s.sessions.create(session('c', 'user:viewer000000001', 'viewer', 3));
  return {
    found: await s.sessions.find(hash('a'), at(10)),
    expired: await s.sessions.find(hash('a'), at(59)),
    local: await s.sessions.list(['local', null], at(10), 10),
    none: await s.sessions.list([], at(10), 10),
    has: [await s.sessions.has('b', ['user:0123456789abcdef'], at(10)), await s.sessions.has('b', ['local'], at(10))],
    revoked: await s.sessions.revokeAll(['local']).then(() => s.sessions.list(['local'], at(10), 10)),
    purged: await s.sessions.purge(at(52)).then(() => s.sessions.list(['user:0123456789abcdef'], at(10), 10)),
  };
}

async function viewers(s: DataStores) {
  const entry = (id: string, kind: 'email' | 'domain', value: string, minute: number) =>
    ({ id, kind, value, createdAt: at(minute), createdBy: 'local' }) as const;
  const added = [
    await s.viewers.add(entry('e1', 'domain', 'example.org', 1), 2),
    await s.viewers.add(entry('e2', 'domain', 'example.org', 2), 2),
    await s.viewers.add(entry('e3', 'email', 'ana@example.com', 3), 2),
    await s.viewers.add(entry('e4', 'email', 'bo@example.com', 4), 2),
  ];
  const identity = { actor: 'user:viewer000000001', issuer: 'https://issuer.example.com/', subject: 's1' };
  await s.viewers.remember({ ...identity, name: 'Lena', email: 'lena@example.org', signedInAt: at(5) });
  await s.viewers.remember({ ...identity, name: null, email: null, signedInAt: at(6) });
  return {
    added,
    entries: await s.viewers.entries(),
    identity: await s.viewers.identity(identity.actor),
    viewers: await s.viewers.viewers(),
    live: await s.viewers.liveSessions(at(10)),
    removed: await s.viewers.remove('e1', at(10)),
    missing: await s.viewers.remove('e1', at(10)),
  };
}

async function uploads(s: DataStores) {
  const files = [
    { path: 'manifest.json', size: 20, sha256: hash('1') },
    { path: 'shots/B.png', size: 300, sha256: hash('2') },
    { path: 'shots/a.png', size: 4000, sha256: hash('3') },
  ];
  const known = await s.uploads.create({ id: 'u1', state: 'open', project: null, files, createdAt: at(1) });
  await s.uploads.recordBlob(hash('2'), 300, at(2));
  await s.uploads.describe('u1', { name: 'Example', revision: 'r1' });
  await s.uploads.create({ id: 'u2', state: 'open', project: 'p', files: files.slice(0, 1), createdAt: at(3) });
  await s.uploads.refuse('u2', 'Refused for the test.');
  await s.uploads.recordBlob(hash('1'), 20, at(4));
  await s.uploads.recordBlob(hash('3'), 4000, at(4));
  await s.uploads.recordImage(
    { sha256: hash('3'), width: 40, height: 30, thumbnail: { sha256: hash('4'), width: 4, height: 3 } },
    9,
    at(5),
  );
  return {
    known: [...known],
    get: await s.uploads.get('u1'),
    fileOf: await s.uploads.fileOf('u1', hash('2')),
    activity: await s.uploads.activity(10),
    images: [...(await s.uploads.images([hash('3'), hash('2'), hash('3')])).entries()],
    outcome: await s.uploads.outcome('u2'),
    removedOpen: await s.uploads.remove('u1'),
    removed: await s.uploads.remove('u2'),
  };
}

async function revisions(s: DataStores) {
  const files = [
    { path: 'manifest.json', size: 20, sha256: hash('1') },
    { path: 'shots/a.png', size: 4000, sha256: hash('3') },
  ];
  const published = [];
  for (const [n, label] of ['r1', 'r2', 'r3'].entries()) {
    const id = `u-${label}`;
    await s.uploads.create({ id, state: 'open', project: null, files, createdAt: at(10 + n) });
    const manifest = n === 2 ? hash('1') : hash(String(5 + n));
    if (n < 2) await s.uploads.recordBlob(manifest, 20, at(10));
    const summary = { cases: n, shots: 1 } as never;
    const revision = { uploadId: id, projectId: 'example', projectName: 'Example', revisionId: `rev-${label}`, label };
    published.push(
      await s.uploads.publish({
        ...revision,
        manifestSha256: manifest,
        summary,
        files,
        createdAt: at(n === 1 ? 10 : 12),
      }),
    );
  }
  const page = await s.projects.revisionPage('example', undefined, 2);
  return {
    published,
    list: await s.projects.list(),
    page,
    next: await s.projects.revisionPage('example', page?.revisions.at(-1)?.id, 2),
    badCursor: await s.projects.revisionPage('example', 'nope', 2),
    refs: await s.projects.revisionRefs('example'),
    latest: await s.projects.revision('example', 'latest'),
    info: await s.projects.revisionInfo('example', 'rev-r1'),
    owner: await s.projects.revisionOwner('rev-r2'),
    projectImage: [
      await s.projects.projectImage('example', hash('3')),
      await s.projects.projectImage('example', hash('1')),
    ],
    servable: [await s.projects.servable(hash('4')), await s.projects.servable(hash('1'))],
    outcome: await s.uploads.outcome('u-r2'),
    blobs: await s.blobList.count(),
  };
}

/** Every answer of the script, in order. */
export async function parityScript(stores: DataStores) {
  return {
    sessions: await sessions(stores),
    viewers: await viewers(stores),
    uploads: await uploads(stores),
    revisions: await revisions(stores),
  };
}
