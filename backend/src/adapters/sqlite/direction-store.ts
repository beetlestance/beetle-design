/* Directions (D5) in SQLite: a row per direction, a row per checkpoint and, per checkpoint, the files
   the direction had changed by then (a null hash: deleted). Each write checks what it depends on in
   its own transaction. */
import type { DatabaseSync } from 'node:sqlite';
import type { DirectionChange } from '../../domain/direction.js';
import type { DesignVersion } from '../../ports/design-store.js';
import type { DirectionStore, NewDirectionVersion } from '../../ports/direction-store.js';
import { directionOf, directionSelect, sameName, type DirectionRow } from '../direction-rows.js';
import { insertAuditEvent } from './access-store.js';
import { designInsert } from './design-store.js';
import { transaction } from './transaction.js';

const versionColumns = `v.id, v.seq, v.created_at AS createdAt, v.created_by AS "by", v.message
  FROM direction_versions v JOIN directions d ON d.id = v.direction_id WHERE d.project_id = ?1 AND d.id = ?2`;

function statements(db: DatabaseSync) {
  return {
    open: db.prepare(`${directionSelect} WHERE d.project_id = ? AND d.state = 'open' ORDER BY d.created_at, d.id`),
    shut: db.prepare(
      `${directionSelect} WHERE d.project_id = ? AND d.state <> 'open' ORDER BY d.closed_at DESC, d.id LIMIT ?`,
    ),
    one: db.prepare(`${directionSelect} WHERE d.project_id = ? AND d.id = ?`),
    head: db.prepare(`SELECT ${versionColumns} ORDER BY v.seq DESC LIMIT 1`),
    byId: db.prepare(`SELECT ${versionColumns} AND v.id = ?3`),
    bySeq: db.prepare(`SELECT ${versionColumns} AND v.seq = ?3`),
    files: db.prepare('SELECT path, sha256 FROM direction_files WHERE version_id = ? ORDER BY path'),
    state: db.prepare('SELECT state, name FROM directions WHERE project_id = ? AND id = ?'),
    names: db.prepare("SELECT name FROM directions WHERE project_id = ? AND state = 'open'"),
    design: db.prepare("SELECT 1 FROM projects WHERE id = ? AND kind = 'design'"),
    designHead: db.prepare('SELECT id, seq FROM design_versions WHERE project_id = ? ORDER BY seq DESC LIMIT 1'),
    add: db.prepare(
      `INSERT INTO directions (project_id, id, name, sentence, state, base_version, created_at, created_by, differs)
       VALUES (?, ?, ?, ?, 'open', ?, ?, ?, '[]')`,
    ),
    version: db.prepare(
      'INSERT INTO direction_versions (id, direction_id, seq, message, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    ),
    file: db.prepare('INSERT INTO direction_files (version_id, path, sha256) VALUES (?, ?, ?)'),
    blob: db.prepare('INSERT OR IGNORE INTO blobs (sha256, size, created_at) VALUES (?, ?, ?)'),
    differs: db.prepare('UPDATE directions SET differs = ? WHERE id = ?'),
    shutOne: db.prepare(
      "UPDATE directions SET state = 'closed', closed_at = ?, closed_by = ?, closed_for = ? WHERE id = ?",
    ),
    used: db.prepare(
      "UPDATE directions SET state = 'used', closed_at = ?, closed_by = ?, used_version = ? WHERE id = ?",
    ),
    others: db.prepare(
      `UPDATE directions SET state = 'closed', closed_at = ?, closed_by = ?, closed_for = ?
       WHERE project_id = ? AND state = 'open'`,
    ),
    drop: [
      'DELETE FROM direction_files WHERE version_id IN (SELECT id FROM direction_versions WHERE direction_id = ?1)',
      'DELETE FROM direction_versions WHERE direction_id = ?1',
      'DELETE FROM design_comments WHERE direction = ?1',
      'DELETE FROM directions WHERE id = ?1',
    ].map((sql) => db.prepare(sql)),
  };
}

type Statements = ReturnType<typeof statements>;

const versionOf = (value: unknown): DesignVersion => {
  const r = value as DesignVersion;
  return { id: r.id, seq: Number(r.seq), name: null, message: r.message, createdAt: r.createdAt, by: r.by };
};

function insert(q: Statements, directionId: string, seq: number, next: NewDirectionVersion): void {
  q.version.run(next.id, directionId, seq, next.message, next.at, next.by);
  for (const { path, sha256, size } of next.changes) {
    if (sha256 !== null) q.blob.run(sha256, size, next.at);
    q.file.run(next.id, path, sha256);
  }
  q.differs.run(JSON.stringify(next.differs), directionId);
}

const state = (q: Statements, projectId: string, id: string) =>
  q.state.get(projectId, id) as { state: string; name: string } | undefined;

/** Why the direction cannot change after `base`; its head's number when it can. */
function after(q: Statements, projectId: string, id: string, base: string) {
  const found = state(q, projectId, id);
  if (!found) return 'missing';
  if (found.state !== 'open') return 'closed';
  const head = versionOf(q.head.get(projectId, id));
  return head.id === base ? { seq: head.seq, name: found.name } : 'stale';
}

function reads(q: Statements): Pick<DirectionStore, 'list' | 'get' | 'version' | 'checkpoint'> {
  const all = (rows: unknown[]) => (rows as DirectionRow[]).map(directionOf);
  return {
    list: async (projectId, closed) => [...all(q.open.all(projectId)), ...all(q.shut.all(projectId, closed))],
    get: async (projectId, id) => all(q.one.all(projectId, id))[0],
    version: async (projectId, id, versionId) => {
      const found = versionId === 'head' ? q.head.get(projectId, id) : q.byId.get(projectId, id, versionId);
      if (found === undefined) return undefined;
      const version = versionOf(found);
      return { ...version, changes: q.files.all(version.id) as unknown as DirectionChange[] };
    },
    checkpoint: async (projectId, id, seq) => (q.bySeq.get(projectId, id, seq) as { id: string } | undefined)?.id,
  };
}

export function sqliteDirectionStore(db: DatabaseSync): DirectionStore {
  const q = statements(db);
  const design = designInsert(db);
  const designHead = (projectId: string) => q.designHead.get(projectId) as { id: string; seq: number } | undefined;
  return {
    ...reads(q),
    create: async (projectId, next, limit) =>
      transaction(db, () => {
        const head = designHead(projectId);
        if (q.design.get(projectId) === undefined || !head) return 'missing';
        const names = q.names.all(projectId) as { name: string }[];
        if (names.length >= limit) return 'full';
        if (names.some((other) => sameName(other.name, next.name))) return 'named';
        q.add.run(projectId, next.id, next.name, next.sentence, head.id, next.at, next.by);
        const first = { id: next.head, message: null, by: next.by, at: next.at, changes: [], differs: [] };
        insert(q, next.id, 1, first);
        return 'created';
      }),
    append: async (projectId, id, base, next) =>
      transaction(db, () => {
        const head = after(q, projectId, id, base);
        if (typeof head === 'string') return head;
        insert(q, id, head.seq + 1, next);
        return 'appended';
      }),
    close: async (projectId, id, by, at) =>
      transaction(db, () => {
        const found = state(q, projectId, id);
        if (!found) return 'missing';
        if (found.state !== 'open') return 'closed';
        q.shutOne.run(at, by, null, id);
        return 'closed_now';
      }),
    use: async (projectId, used, { designHead: merged, version }) =>
      transaction(db, () => {
        const names: string[] = [];
        for (const { id, head } of used) {
          const mine = after(q, projectId, id, head);
          if (typeof mine === 'string') return mine;
          names.push(mine.name);
        }
        const current = designHead(projectId);
        if (!current || current.id !== merged) return 'moved';
        design(projectId, Number(current.seq) + 1, version);
        for (const { id } of used) q.used.run(version.at, version.by, version.id, id);
        // The others say which was used instead, where it was only one.
        q.others.run(version.at, version.by, names.length === 1 ? (names[0] ?? null) : null, projectId);
        return 'used';
      }),
    remove: async (projectId, id, record) =>
      transaction(db, () => {
        const found = state(q, projectId, id);
        if (!found) return 'missing';
        if (found.state === 'open') return 'open';
        for (const statement of q.drop) statement.run(id);
        insertAuditEvent(db, record);
        return 'removed';
      }),
  };
}
