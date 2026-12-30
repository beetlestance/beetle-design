/* Moving a project to a new id in one transaction (the sample's one-time move to `_sample`).
   Foreign keys are on and not deferred, so the new project row is written first, its revisions,
   review and uploads are pointed at it, and the old row is deleted last. */
import type { DatabaseSync } from 'node:sqlite';
import type { ProjectMove } from '../../ports/project-store.js';
import { transaction } from './transaction.js';

export function sqliteProjectMove(db: DatabaseSync): (from: string, to: string) => Promise<ProjectMove> {
  const q = {
    exists: db.prepare('SELECT 1 FROM projects WHERE id = ?'),
    copy: db.prepare(
      `INSERT INTO projects (id, name, kind, created_at, organisation_id, largest_text)
       SELECT ?, name, kind, created_at, organisation_id, largest_text FROM projects WHERE id = ?`,
    ),
    uploads: db.prepare(
      'UPDATE uploads SET project = ?1 WHERE project = ?2 AND id IN (SELECT upload_id FROM revisions WHERE project_id = ?2)',
    ),
    revisions: db.prepare('UPDATE revisions SET project_id = ? WHERE project_id = ?'),
    review: db.prepare('UPDATE reviews SET project_id = ? WHERE project_id = ?'),
    design: db.prepare('UPDATE design_versions SET project_id = ? WHERE project_id = ?'),
    comments: db.prepare('UPDATE design_comments SET project_id = ? WHERE project_id = ?'),
    decisions: db.prepare('UPDATE design_decisions SET project_id = ? WHERE project_id = ?'),
    sorted: db.prepare('UPDATE design_sorted SET project_id = ? WHERE project_id = ?'),
    parts: db.prepare('UPDATE design_part_approvals SET project_id = ? WHERE project_id = ?'),
    results: db.prepare('UPDATE design_results SET project_id = ? WHERE project_id = ?'),
    directions: db.prepare('UPDATE directions SET project_id = ? WHERE project_id = ?'),
    grants: db.prepare('UPDATE grants SET project = ? WHERE project = ?'),
    drop: db.prepare('DELETE FROM projects WHERE id = ?'),
  };
  return async (from, to) =>
    transaction(db, (): ProjectMove => {
      if (q.exists.get(from) === undefined) return 'missing';
      if (q.exists.get(to) !== undefined) return 'taken';
      q.copy.run(to, from);
      // Uploads first: they are found by the revisions that still name the old id.
      q.uploads.run(to, from);
      q.revisions.run(to, from);
      q.review.run(to, from);
      q.design.run(to, from);
      q.comments.run(to, from);
      q.decisions.run(to, from);
      q.sorted.run(to, from);
      q.parts.run(to, from);
      q.directions.run(to, from);
      q.results.run(to, from);
      q.grants.run(to, from);
      q.drop.run(from);
      return 'moved';
    });
}
