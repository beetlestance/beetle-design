/* Designs' internal versions in PostgreSQL; the same rules as adapters/sqlite/design-store.ts.
   Creating or appending runs in one transaction holding the write lock. */
import type pg from 'pg';
import type { DesignStore, DesignVersion, NewDesignVersion } from '../../ports/design-store.js';
import { DEFAULT_LARGEST_TEXT, type LargestText } from '../../domain/project.js';
import { postgresElsewhere } from './elsewhere.js';
import { one, rows, transaction, type Sql } from './sql.js';

const columns = 'id, seq, name, message, created_at AS "createdAt", created_by AS "by" FROM design_versions';

const q = {
  design: "SELECT id, name FROM projects WHERE id = $1 AND kind = 'design'",
  kind: 'SELECT kind FROM projects WHERE id = $1',
  text: 'SELECT largest_text AS size FROM projects WHERE id = $1',
  page: `SELECT ${columns} WHERE project_id = $1 ORDER BY seq DESC LIMIT $2`,
  count: 'SELECT count(*) AS n FROM design_versions WHERE project_id = $1',
  head: `SELECT ${columns} WHERE project_id = $1 ORDER BY seq DESC LIMIT 1`,
  byId: `SELECT ${columns} WHERE project_id = $1 AND id = $2`,
  files: 'SELECT path, sha256 FROM design_version_files WHERE version_id = $1 ORDER BY path',
  names: 'SELECT id, seq, name FROM design_versions WHERE project_id = $1 AND name IS NOT NULL ORDER BY seq',
  named: 'SELECT count(*) AS n FROM design_versions WHERE project_id = $1 AND name IS NOT NULL',
  project: `INSERT INTO projects (id, name, kind, created_at, organisation_id)
            VALUES ($1, $2, 'design', $3, COALESCE($4, (SELECT id FROM organisations ORDER BY created_at, id LIMIT 1)))`,
  both: "UPDATE projects SET kind = 'design' WHERE id = $1",
  blobs: `INSERT INTO blobs (sha256, size, created_at)
          SELECT f.*, $3 FROM unnest($1::text[], $2::bigint[]) AS f ON CONFLICT (sha256) DO NOTHING`,
  version:
    'INSERT INTO design_versions (id, project_id, seq, name, message, created_at, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)',
  addFiles: `INSERT INTO design_version_files (version_id, path, sha256)
             SELECT $1, * FROM unnest($2::text[], $3::text[])`,
  rename: 'UPDATE design_versions SET name = $1, message = $2 WHERE id = $3',
};

const count = async (sql: Sql, text: string, projectId: string) =>
  Number((await one<{ n: string | number }>(sql, text, [projectId]))?.n ?? 0);

const version = (r: DesignVersion): DesignVersion => ({ ...r, seq: Number(r.seq) });

/** Adds a version and its files, inside the caller's transaction. */
export async function insertDesignVersion(
  sql: Sql,
  projectId: string,
  seq: number,
  next: NewDesignVersion,
): Promise<void> {
  const name = next.named ? `v${(await count(sql, q.named, projectId)) + 1}` : null;
  await sql.query(q.version, [next.id, projectId, seq, name, next.message, next.at, next.by]);
  // One statement each, however many files: the write lock is held until the last of them.
  const hashes = next.files.map((f) => f.sha256);
  await sql.query(q.blobs, [hashes, next.files.map((f) => f.size), next.at]);
  await sql.query(q.addFiles, [next.id, next.files.map((f) => f.path), hashes]);
}

export function postgresDesignStore(pool: pg.Pool): DesignStore {
  return {
    design: (projectId) => one<{ id: string; name: string }>(pool, q.design, [projectId]),
    largestText: async (projectId) =>
      Number((await one<{ size: number }>(pool, q.text, [projectId]))?.size ?? DEFAULT_LARGEST_TEXT) as LargestText,
    versions: async (projectId, limit) => ({
      versions: (await rows<DesignVersion>(pool, q.page, [projectId, limit])).map(version),
      total: await count(pool, q.count, projectId),
    }),
    version: async (projectId, versionId) => {
      const found =
        versionId === 'head'
          ? await one<DesignVersion>(pool, q.head, [projectId])
          : await one<DesignVersion>(pool, q.byId, [projectId, versionId]);
      if (!found) return undefined;
      return { ...version(found), files: await rows<{ path: string; sha256: string }>(pool, q.files, [found.id]) };
    },
    namedCount: (projectId) => count(pool, q.named, projectId),
    named: async (projectId) =>
      (await rows<{ id: string; seq: number | string; name: string }>(pool, q.names, [projectId])).map((v) => ({
        ...v,
        seq: Number(v.seq),
      })),
    create: (project, next) =>
      transaction(pool, async (sql) => {
        const existing = await one<{ kind: string }>(sql, q.kind, [project.id]);
        if (await postgresElsewhere(sql, project.id, project.organisation)) return 'elsewhere';
        if (existing?.kind === 'design') return 'taken';
        if (existing) await sql.query(q.both, [project.id]);
        else await sql.query(q.project, [project.id, project.name, next.at, project.organisation]);
        await insertDesignVersion(sql, project.id, 1, next);
        return 'created';
      }),
    append: (projectId, base, next) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        const head = await one<DesignVersion>(sql, q.head, [projectId]);
        if (!head || head.id !== base) return 'stale';
        await insertDesignVersion(sql, projectId, Number(head.seq) + 1, next);
        return 'appended';
      }),
    name: (projectId, base, message) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        const head = await one<DesignVersion>(sql, q.head, [projectId]);
        if (!head || head.id !== base) return 'stale';
        if (head.name !== null) return 'named';
        await sql.query(q.rename, [`v${(await count(sql, q.named, projectId)) + 1}`, message, base]);
        return 'done';
      }),
  };
}
