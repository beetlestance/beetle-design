/* Designs' internal versions in SQLite: a version row and one row per file naming its blob.
   Creating or appending a version runs in one transaction, which also records any blob it names
   that the installation did not know yet. */
import type { DatabaseSync } from 'node:sqlite';
import type { DesignStore, DesignVersion, NewDesignVersion } from '../../ports/design-store.js';
import { DEFAULT_LARGEST_TEXT, type LargestText } from '../../domain/project.js';
import { sqliteElsewhere } from './elsewhere.js';
import { transaction } from './transaction.js';

const columns = 'id, seq, name, message, created_at AS createdAt, created_by AS "by" FROM design_versions';

function statements(db: DatabaseSync) {
  return {
    design: db.prepare("SELECT id, name FROM projects WHERE id = ? AND kind = 'design'"),
    kind: db.prepare('SELECT kind FROM projects WHERE id = ?'),
    text: db.prepare('SELECT largest_text AS size FROM projects WHERE id = ?'),
    page: db.prepare(`SELECT ${columns} WHERE project_id = ? ORDER BY seq DESC LIMIT ?`),
    count: db.prepare('SELECT count(*) AS n FROM design_versions WHERE project_id = ?'),
    head: db.prepare(`SELECT ${columns} WHERE project_id = ? ORDER BY seq DESC LIMIT 1`),
    byId: db.prepare(`SELECT ${columns} WHERE project_id = ? AND id = ?`),
    files: db.prepare('SELECT path, sha256 FROM design_version_files WHERE version_id = ? ORDER BY path'),
    names: db.prepare(
      'SELECT id, seq, name FROM design_versions WHERE project_id = ? AND name IS NOT NULL ORDER BY seq',
    ),
    named: db.prepare('SELECT count(*) AS n FROM design_versions WHERE project_id = ? AND name IS NOT NULL'),
    project: db.prepare(
      `INSERT INTO projects (id, name, kind, created_at, organisation_id)
       VALUES (?, ?, 'design', ?, COALESCE(?, (SELECT id FROM organisations ORDER BY created_at, id LIMIT 1)))`,
    ),
    both: db.prepare("UPDATE projects SET kind = 'design' WHERE id = ?"),
    blob: db.prepare('INSERT OR IGNORE INTO blobs (sha256, size, created_at) VALUES (?, ?, ?)'),
    version: db.prepare(
      'INSERT INTO design_versions (id, project_id, seq, name, message, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ),
    file: db.prepare('INSERT INTO design_version_files (version_id, path, sha256) VALUES (?, ?, ?)'),
    rename: db.prepare('UPDATE design_versions SET name = ?, message = ? WHERE id = ?'),
  };
}

type Statements = ReturnType<typeof statements>;

const row = (value: unknown): DesignVersion => {
  const r = value as DesignVersion;
  return { id: r.id, seq: Number(r.seq), name: r.name, message: r.message, createdAt: r.createdAt, by: r.by };
};

function insert(q: Statements, projectId: string, seq: number, version: NewDesignVersion): void {
  const name = version.named ? `v${Number((q.named.get(projectId) as { n: number }).n) + 1}` : null;
  q.version.run(version.id, projectId, seq, name, version.message, version.at, version.by);
  for (const file of version.files) {
    q.blob.run(file.sha256, file.size, version.at);
    q.file.run(version.id, file.path, file.sha256);
  }
}

/** Adds a version and its files, inside the caller's transaction. */
export function designInsert(db: DatabaseSync) {
  const q = statements(db);
  return (projectId: string, seq: number, version: NewDesignVersion) => insert(q, projectId, seq, version);
}

export function sqliteDesignStore(db: DatabaseSync): DesignStore {
  const q = statements(db);
  const elsewhere = sqliteElsewhere(db);
  return {
    design: async (projectId) => q.design.get(projectId) as { id: string; name: string } | undefined,
    largestText: async (projectId) =>
      Number((q.text.get(projectId) as { size: number } | undefined)?.size ?? DEFAULT_LARGEST_TEXT) as LargestText,
    versions: async (projectId, limit) => ({
      versions: q.page.all(projectId, limit).map(row),
      total: Number((q.count.get(projectId) as { n: number }).n),
    }),
    version: async (projectId, versionId) => {
      const found = versionId === 'head' ? q.head.get(projectId) : q.byId.get(projectId, versionId);
      if (found === undefined) return undefined;
      const version = row(found);
      return { ...version, files: q.files.all(version.id) as unknown as { path: string; sha256: string }[] };
    },
    namedCount: async (projectId) => Number((q.named.get(projectId) as { n: number }).n),
    named: async (projectId) =>
      (q.names.all(projectId) as { id: string; seq: number; name: string }[]).map(({ id, seq, name }) => ({
        ...{ id, name },
        seq: Number(seq),
      })),
    create: async (project, version) =>
      transaction(db, () => {
        const existing = q.kind.get(project.id) as { kind: string } | undefined;
        if (elsewhere(project.id, project.organisation)) return 'elsewhere';
        if (existing?.kind === 'design') return 'taken';
        if (existing) q.both.run(project.id);
        else q.project.run(project.id, project.name, version.at, project.organisation);
        insert(q, project.id, 1, version);
        return 'created';
      }),
    append: async (projectId, base, version) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        const head = q.head.get(projectId);
        if (head === undefined || row(head).id !== base) return 'stale';
        insert(q, projectId, row(head).seq + 1, version);
        return 'appended';
      }),
    name: async (projectId, base, message) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        const head = q.head.get(projectId);
        if (head === undefined || row(head).id !== base) return 'stale';
        if (row(head).name !== null) return 'named';
        q.rename.run(`v${Number((q.named.get(projectId) as { n: number }).n) + 1}`, message, base);
        return 'done';
      }),
  };
}
