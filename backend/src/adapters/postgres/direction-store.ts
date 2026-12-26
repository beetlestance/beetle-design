/* Directions (D5) in PostgreSQL; the same rules as adapters/sqlite/direction-store.ts. Each write is
   one transaction holding the write lock. */
import type pg from 'pg';
import type { DirectionChange } from '../../domain/direction.js';
import type { DesignVersion } from '../../ports/design-store.js';
import type { DirectionStore, NewDirectionVersion } from '../../ports/direction-store.js';
import { directionOf, directionSelect, sameName, type DirectionRow } from '../direction-rows.js';
import { insertAuditEvent } from './access-store.js';
import { insertDesignVersion } from './design-store.js';
import { one, rows, transaction, type Sql } from './sql.js';

const versionColumns = `v.id, v.seq, v.created_at AS "createdAt", v.created_by AS "by", v.message
  FROM direction_versions v JOIN directions d ON d.id = v.direction_id WHERE d.project_id = $1 AND d.id = $2`;

const q = {
  open: `${directionSelect} WHERE d.project_id = $1 AND d.state = 'open' ORDER BY d.created_at, d.id`,
  shut: `${directionSelect} WHERE d.project_id = $1 AND d.state <> 'open' ORDER BY d.closed_at DESC, d.id LIMIT $2`,
  one: `${directionSelect} WHERE d.project_id = $1 AND d.id = $2`,
  head: `SELECT ${versionColumns} ORDER BY v.seq DESC LIMIT 1`,
  byId: `SELECT ${versionColumns} AND v.id = $3`,
  bySeq: `SELECT ${versionColumns} AND v.seq = $3`,
  files: 'SELECT path, sha256 FROM direction_files WHERE version_id = $1 ORDER BY path',
  state: 'SELECT state, name FROM directions WHERE project_id = $1 AND id = $2',
  names: "SELECT name FROM directions WHERE project_id = $1 AND state = 'open'",
  design: "SELECT 1 FROM projects WHERE id = $1 AND kind = 'design'",
  designHead: 'SELECT id, seq FROM design_versions WHERE project_id = $1 ORDER BY seq DESC LIMIT 1',
  add: `INSERT INTO directions (project_id, id, name, sentence, state, base_version, created_at, created_by, differs)
        VALUES ($1, $2, $3, $4, 'open', $5, $6, $7, '[]')`,
  version:
    'INSERT INTO direction_versions (id, direction_id, seq, message, created_at, created_by) VALUES ($1, $2, $3, $4, $5, $6)',
  addFiles: `INSERT INTO direction_files (version_id, path, sha256)
             SELECT $1, * FROM unnest($2::text[], $3::text[])`,
  blobs: `INSERT INTO blobs (sha256, size, created_at)
          SELECT f.*, $3 FROM unnest($1::text[], $2::bigint[]) AS f ON CONFLICT (sha256) DO NOTHING`,
  differs: 'UPDATE directions SET differs = $1 WHERE id = $2',
  shutOne: "UPDATE directions SET state = 'closed', closed_at = $1, closed_by = $2, closed_for = $3 WHERE id = $4",
  used: "UPDATE directions SET state = 'used', closed_at = $1, closed_by = $2, used_version = $3 WHERE id = $4",
  others: `UPDATE directions SET state = 'closed', closed_at = $1, closed_by = $2, closed_for = $3
           WHERE project_id = $4 AND state = 'open'`,
  drop: [
    'DELETE FROM direction_files WHERE version_id IN (SELECT id FROM direction_versions WHERE direction_id = $1)',
    'DELETE FROM direction_versions WHERE direction_id = $1',
    'DELETE FROM design_comments WHERE direction = $1',
    'DELETE FROM directions WHERE id = $1',
  ],
};

const versionOf = (r: DesignVersion): DesignVersion => ({ ...r, seq: Number(r.seq), name: null });

const headOf = async (sql: Sql, projectId: string, id: string) =>
  one<DesignVersion>(sql, q.head, [projectId, id]).then((found) => found && versionOf(found));

async function insert(sql: Sql, directionId: string, seq: number, next: NewDirectionVersion): Promise<void> {
  await sql.query(q.version, [next.id, directionId, seq, next.message, next.at, next.by]);
  // A removed file has no content to record.
  const written = next.changes.filter((c) => c.sha256 !== null);
  await sql.query(q.blobs, [written.map((c) => c.sha256), written.map((c) => c.size), next.at]);
  await sql.query(q.addFiles, [next.id, next.changes.map((c) => c.path), next.changes.map((c) => c.sha256)]);
  await sql.query(q.differs, [JSON.stringify(next.differs), directionId]);
}

const state = (sql: Sql, projectId: string, id: string) =>
  one<{ state: string; name: string }>(sql, q.state, [projectId, id]);

/** Why the direction cannot change after `base`; its head's number when it can. */
async function after(sql: Sql, projectId: string, id: string, base: string) {
  const found = await state(sql, projectId, id);
  if (!found) return 'missing';
  if (found.state !== 'open') return 'closed';
  const head = await headOf(sql, projectId, id);
  return head?.id === base ? { seq: head.seq, name: found.name } : 'stale';
}

const designHead = (sql: Sql, projectId: string) =>
  one<{ id: string; seq: number | string }>(sql, q.designHead, [projectId]);

function reads(pool: pg.Pool): Pick<DirectionStore, 'list' | 'get' | 'version' | 'checkpoint'> {
  const all = async (text: string, values: unknown[]) =>
    (await rows<DirectionRow>(pool, text, values)).map(directionOf);
  return {
    list: async (projectId, closed) => [
      ...(await all(q.open, [projectId])),
      ...(await all(q.shut, [projectId, closed])),
    ],
    get: async (projectId, id) => (await all(q.one, [projectId, id]))[0],
    version: async (projectId, id, versionId) => {
      const found =
        versionId === 'head'
          ? await headOf(pool, projectId, id)
          : await one<DesignVersion>(pool, q.byId, [projectId, id, versionId]);
      if (!found) return undefined;
      return { ...versionOf(found), changes: await rows<DirectionChange>(pool, q.files, [found.id]) };
    },
    checkpoint: async (projectId, id, seq) => (await one<{ id: string }>(pool, q.bySeq, [projectId, id, seq]))?.id,
  };
}

export function postgresDirectionStore(pool: pg.Pool): DirectionStore {
  return {
    ...reads(pool),
    create: (projectId, next, limit) =>
      transaction(pool, async (sql) => {
        const head = await designHead(sql, projectId);
        if ((await one(sql, q.design, [projectId])) === undefined || !head) return 'missing';
        const names = await rows<{ name: string }>(sql, q.names, [projectId]);
        if (names.length >= limit) return 'full';
        if (names.some((other) => sameName(other.name, next.name))) return 'named';
        await sql.query(q.add, [projectId, next.id, next.name, next.sentence, head.id, next.at, next.by]);
        const first = { id: next.head, message: null, by: next.by, at: next.at, changes: [], differs: [] };
        await insert(sql, next.id, 1, first);
        return 'created';
      }),
    append: (projectId, id, base, next) =>
      transaction(pool, async (sql) => {
        const head = await after(sql, projectId, id, base);
        if (typeof head === 'string') return head;
        await insert(sql, id, head.seq + 1, next);
        return 'appended';
      }),
    close: (projectId, id, by, at) =>
      transaction(pool, async (sql) => {
        const found = await state(sql, projectId, id);
        if (!found) return 'missing';
        if (found.state !== 'open') return 'closed';
        await sql.query(q.shutOne, [at, by, null, id]);
        return 'closed_now';
      }),
    use: (projectId, used, { designHead: merged, version }) =>
      transaction(pool, async (sql) => {
        const names: string[] = [];
        for (const { id, head } of used) {
          const mine = await after(sql, projectId, id, head);
          if (typeof mine === 'string') return mine;
          names.push(mine.name);
        }
        const current = await designHead(sql, projectId);
        if (!current || current.id !== merged) return 'moved';
        await insertDesignVersion(sql, projectId, Number(current.seq) + 1, version);
        for (const { id } of used) await sql.query(q.used, [version.at, version.by, version.id, id]);
        // The others say which was used instead, where it was only one.
        const instead = names.length === 1 ? (names[0] ?? null) : null;
        await sql.query(q.others, [version.at, version.by, instead, projectId]);
        return 'used';
      }),
    remove: (projectId, id, record) =>
      transaction(pool, async (sql) => {
        const found = await state(sql, projectId, id);
        if (!found) return 'missing';
        if (found.state === 'open') return 'open';
        for (const statement of q.drop) await sql.query(statement, [id]);
        await insertAuditEvent(sql, record);
        return 'removed';
      }),
  };
}
