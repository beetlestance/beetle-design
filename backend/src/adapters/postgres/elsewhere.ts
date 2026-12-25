/* As adapters/sqlite/elsewhere.ts, inside the writer's transaction. */
import { one, type Sql } from './sql.js';

export async function postgresElsewhere(sql: Sql, projectId: string, named: string | null): Promise<boolean> {
  if (named === null) return false;
  const found = await one<{ organisation: string }>(
    sql,
    'SELECT organisation_id AS organisation FROM projects WHERE id = $1',
    [projectId],
  );
  if (found) return found.organisation !== named;
  return (await one(sql, 'SELECT 1 FROM organisations WHERE id = $1', [named])) === undefined;
}
