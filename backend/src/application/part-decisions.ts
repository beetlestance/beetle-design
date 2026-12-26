/* Approving components and Stylesheet pages at a named version, several in one go (a sheet of
   components is one action), and withdrawing it. */
import {
  iconComponent,
  type DesignApprovalsRequest,
  type DesignApprovalsResponse,
  type DesignPartApproval,
} from '@beetle-design/contracts';
import { componentFile, coverOf, hasIcons, pageIds, partKey, pieceOf, type PartRef } from '../domain/design-units.js';
import type { DesignProblem } from '../domain/design.js';
import type { Files } from '../domain/handoff-parts.js';
import { newMemo, type Memo } from '../domain/screen-differs.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { missing, refused, unknownVersion, versionFiles, type DesignReviewDeps } from './design-review.js';

/** The parts a request names, components first. */
export const partsNamed = ({ components = [], pages = [] }: Pick<DesignApprovalsRequest, 'components' | 'pages'>) => [
  ...[...new Set(components)].map((name) => ({ kind: 'component' as const, name })),
  ...[...new Set(pages)].map((name) => ({ kind: 'page' as const, name })),
];

/** Why the version has no such thing to approve. */
function lacking(files: Files, ref: PartRef, memo: Memo): DesignProblem | undefined {
  const { kind, name } = ref;
  const path = kind === 'component' ? '/components' : '/pages';
  const say = (message: string) => ({ path, message });
  if (kind === 'component') {
    if (name === iconComponent && hasIcons(files, memo)) return say(`${name} is approved as the icons page`);
    if (!files.has(componentFile(name))) return say(`component ${name} is not in this version`);
    if (pieceOf(files, componentFile(name), memo)) return say(`${name} is a piece, which is not approved by itself`);
    return undefined;
  }
  if (!pageIds.includes(name)) return say(`${name} is not a page: ${pageIds.join(', ')}`);
  return coverOf(files, ref, memo).size > 0 ? undefined : say(`this version has nothing on the ${name} page`);
}

/** Approves every part named, or none of them. */
export async function approveDesignParts(
  deps: DesignReviewDeps,
  project: string,
  actor: Actor,
  request: DesignApprovalsRequest,
): Promise<Outcome<DesignApprovalsResponse>> {
  if (!(await deps.designs.design(project))) return missing();
  const version = await deps.designs.version(project, request.version);
  const files = version && (await versionFiles(deps, { project }, request.version));
  if (!files) return refused('decision_refused', [unknownVersion(request.version, { project })]);
  if (version.name === null) return fail(409, 'not_named', 'Decisions are for named versions.');
  const parts = partsNamed(request);
  if (parts.length === 0) return fail(400, 'invalid_request', 'Name the components or pages to approve.');
  const memo = newMemo();
  const problems = parts.flatMap((ref) => lacking(files, ref, memo) ?? []);
  if (problems.length > 0) return refused('decision_refused', problems);
  const approvals: DesignPartApproval[] = parts.map((ref) => ({
    ...ref,
    version: request.version,
    decidedAt: deps.runtime.now().toISOString(),
    decidedBy: actor.name,
    ...(request.alone && { alone: true }),
  }));
  if ((await deps.designReviews.approveParts(project, approvals)) === 'missing') return missing();
  return { ok: true, value: { approvals } };
}

/** Withdraws the approvals of every part named; one without an approval is left as it is. */
export async function clearDesignApprovals(
  deps: DesignReviewDeps,
  project: string,
  request: Pick<DesignApprovalsRequest, 'components' | 'pages'>,
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  const parts = partsNamed(request);
  if (parts.length === 0) return fail(400, 'invalid_request', 'Name the components or pages.');
  await deps.designReviews.clearParts(project, parts.map(partKey));
  return { ok: true, value: undefined };
}
