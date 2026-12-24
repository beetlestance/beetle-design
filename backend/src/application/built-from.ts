/* The design's version an upload was built from (D6): named by the upload, kept with its revision, so
   that comparing starts from the version the screenshots answer to. */
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignStore } from '../ports/design-store.js';

/** The id of the named version of the project's design; null when the upload names none. */
export async function builtFrom(
  designs: Pick<DesignStore, 'named'>,
  { project, design }: { project?: string | undefined; design?: string | undefined },
): Promise<Outcome<string | null>> {
  if (design === undefined) return { ok: true, value: null };
  if (project === undefined) return fail(400, 'invalid_request', 'design needs project: the one that has the design.');
  const found = (await designs.named(project)).find((v) => v.id === design || v.name === design);
  if (found) return { ok: true, value: found.id };
  return fail(422, 'design_version_unknown', `Project ${project} has no design with a named version ${design}.`);
}
