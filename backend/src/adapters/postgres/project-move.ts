/* Moving a project to a new id in one transaction holding the write lock, as
   adapters/sqlite/project-move.ts does: the new project row first, its revisions, review and
   uploads pointed at it, the old row deleted last, so no foreign key is broken in between. */
import type pg from 'pg';
import type { ProjectMove } from '../../ports/project-store.js';
import { one, transaction, type Sql } from './sql.js';

const q = {
  exists: 'SELECT 1 FROM projects WHERE id = $1',
  copy: `INSERT INTO projects (id, name, kind, created_at, organisation_id, largest_text)
         SELECT $1::text, name, kind, created_at, organisation_id, largest_text FROM projects WHERE id = $2`,
  uploads:
    'UPDATE uploads SET project = $1 WHERE project = $2 AND id IN (SELECT upload_id FROM revisions WHERE project_id = $2)',
  revisions: 'UPDATE revisions SET project_id = $1 WHERE project_id = $2',
  review: 'UPDATE reviews SET project_id = $1 WHERE project_id = $2',
  design: 'UPDATE design_versions SET project_id = $1 WHERE project_id = $2',
  comments: 'UPDATE design_comments SET project_id = $1 WHERE project_id = $2',
  decisions: 'UPDATE design_decisions SET project_id = $1 WHERE project_id = $2',
  sorted: 'UPDATE design_sorted SET project_id = $1 WHERE project_id = $2',
  parts: 'UPDATE design_part_approvals SET project_id = $1 WHERE project_id = $2',
  results: 'UPDATE design_results SET project_id = $1 WHERE project_id = $2',
  directions: 'UPDATE directions SET project_id = $1 WHERE project_id = $2',
  grants: 'UPDATE grants SET project = $1 WHERE project = $2',
  drop: 'DELETE FROM projects WHERE id = $1',
};

async function move(sql: Sql, from: string, to: string): Promise<ProjectMove> {
  if ((await one(sql, q.exists, [from])) === undefined) return 'missing';
  if ((await one(sql, q.exists, [to])) !== undefined) return 'taken';
  // Uploads first: they are found by the revisions that still name the old id.
  const design = [q.design, q.comments, q.decisions, q.sorted, q.parts, q.directions, q.results];
  const steps = [q.copy, q.uploads, q.revisions, q.review, ...design, q.grants];
  for (const step of steps) await sql.query(step, [to, from]);
  await sql.query(q.drop, [from]);
  return 'moved';
}

export function postgresProjectMove(pool: pg.Pool): (from: string, to: string) => Promise<ProjectMove> {
  return (from, to) => transaction(pool, (sql) => move(sql, from, to));
}
