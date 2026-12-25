/* The sample design shipped in the image (D2): installed at startup as project `_design`, through
   the same checks as any design's files. A removed sample design is never put back; one the
   installation still owns (no one else made its newest version) follows the shipped files. */
import type { SampleDesign } from '../ports/sample.js';
import { createDesign, nameNewVersion, type DesignDeps } from './design.js';

export const sampleDesignId = '_design';
const name = 'Sample: Mossy design';
const message = 'The sample design shipped with Beetle Design.';
const by = 'installation';

export type SampleDesignResult =
  | { kind: 'current' }
  | { kind: 'removed' }
  | { kind: 'kept' }
  | { kind: 'installed' }
  | { kind: 'updated' }
  | { kind: 'refused'; reason: string };

export async function installSampleDesign(deps: DesignDeps & { sample: SampleDesign }): Promise<SampleDesignResult> {
  const files = await deps.sample.files();
  const head = await deps.designs.version(sampleDesignId, 'head');
  if (!head) {
    if (await deps.sample.installed()) return { kind: 'removed' };
    const sample = { id: sampleDesignId, name, files, message, by, organisation: null };
    const created = await createDesign(deps, sample);
    if (!created.ok) return { kind: 'refused', reason: created.failure.message };
    if (created.value === 'taken') return { kind: 'refused', reason: `Project ${sampleDesignId} is not a design.` };
    await deps.sample.recordInstalled();
    return { kind: 'installed' };
  }
  if (head.by !== by) return { kind: 'kept' };
  const named = await nameNewVersion(deps, sampleDesignId, { files, message, by });
  if (!named.ok) return { kind: 'refused', reason: named.failure.message };
  return named.value === 'appended' ? { kind: 'updated' } : { kind: 'current' };
}
