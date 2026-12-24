/* A project's two sides (D3): its live design and its implementation's screenshots. They pair by
   id in the viewer. */
import type { SidesResponse } from '@beetle-design/contracts';
import { fail, type Outcome } from '../domain/upload.js';
import type { SidesStore } from '../ports/sides-store.js';

export interface SidesDeps {
  sides: SidesStore;
}

export async function readSides(deps: SidesDeps, project: string): Promise<Outcome<SidesResponse>> {
  const sides = await deps.sides.read(project);
  return sides ? { ok: true, value: sides } : fail(404, 'project_not_found', 'No such project.');
}
