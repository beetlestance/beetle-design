import type { ProjectSummary } from '../domain/project.js';

/** Reads projects. Implemented by the SQLite adapter; tests may supply their own. */
export interface ProjectStore {
  list(): ProjectSummary[];
}
