import type { ProjectSummary } from '../domain/project.js';

/** Reads projects with their latest revision. Implemented by the SQLite adapter. */
export interface ProjectStore {
  list(): ProjectSummary[];
}
