/* Whether a write naming an organisation would land in another: the project is in a different one
   (moved meanwhile), or the organisation a new project would go into is gone. Asked inside the
   writer's transaction. */
import type { DatabaseSync } from 'node:sqlite';

export function sqliteElsewhere(db: DatabaseSync) {
  const project = db.prepare('SELECT organisation_id AS organisation FROM projects WHERE id = ?');
  const organisation = db.prepare('SELECT 1 FROM organisations WHERE id = ?');
  return (projectId: string, named: string | null): boolean => {
    if (named === null) return false;
    const found = project.get(projectId) as { organisation: string } | undefined;
    return found ? found.organisation !== named : organisation.get(named) === undefined;
  };
}
