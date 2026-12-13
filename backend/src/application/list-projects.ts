import type { ProjectStore } from '../ports/project-store.js';
import type { ProjectSummary } from '../domain/project.js';

/** Every project on this installation, most recent first. */
export function listProjects(store: ProjectStore): { projects: ProjectSummary[] } {
  return { projects: store.list() };
}
