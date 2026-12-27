/* Approving components and Stylesheet pages at a named version, several in one go (a sheet of
   components is one action), and withdrawing it. States approved in the same action are taken back
   with them: they carry the same time. */
import {
  iconComponent,
  type DesignApprovalsRequest,
  type DesignApprovalsResponse,
  type DesignDecision,
  type DesignPartApproval,
} from '@beetle-design/contracts';
import { componentFile, coverOf, hasIcons, pageIds, partKey, pieceOf, type PartRef } from '../domain/design-units.js';
import type { DesignProblem } from '../domain/design.js';
import type { Files } from '../domain/handoff-parts.js';
import { newMemo, type Memo } from '../domain/screen-differs.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { stateLacking } from './design-decisions.js';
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

/** Approves every part and every state named, or nothing at all. */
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
  const memo = newMemo();
  const states = (request.states ?? []).flatMap(({ screen, states }) => states.map((state) => ({ screen, state })));
  if (parts.length + states.length === 0)
    return fail(400, 'invalid_request', 'Name the components, pages or states to approve.');
  const problems = [
    ...parts.flatMap((ref) => lacking(files, ref, memo) ?? []),
    ...states.flatMap(({ screen, state }) => stateLacking(files, screen, state) ?? []),
  ];
  if (problems.length > 0) return refused('decision_refused', problems);
  const made = { version: request.version, decidedAt: deps.runtime.now().toISOString(), decidedBy: actor.name };
  const approvals: DesignPartApproval[] = parts.map((ref) => ({
    ...ref,
    ...made,
    ...(request.alone && { alone: true }),
  }));
  const decisions: DesignDecision[] = states.map((at) => ({ ...at, ...made, decision: 'approved' }));
  if ((await deps.designReviews.approveParts(project, approvals, decisions)) === 'missing') return missing();
  return { ok: true, value: { approvals } };
}

/** The states approved in the same action as one of these parts, and not again since. */
async function approvedWith(deps: DesignReviewDeps, project: string, keys: readonly string[]) {
  const { parts, decisions } = await deps.designReviews.read(project);
  const actions = new Set(parts.filter((a) => keys.includes(partKey(a))).map((a) => `${a.decidedAt} ${a.decidedBy}`));
  return decisions.filter((d) => d.state !== undefined && actions.has(`${d.decidedAt} ${d.decidedBy}`));
}

/** Withdraws the approvals of every part named, with the states approved in the same action; one
    without an approval is left as it is. */
export async function clearDesignApprovals(
  deps: DesignReviewDeps,
  project: string,
  request: Pick<DesignApprovalsRequest, 'components' | 'pages'>,
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  const parts = partsNamed(request);
  if (parts.length === 0) return fail(400, 'invalid_request', 'Name the components or pages.');
  const keys = parts.map(partKey);
  await deps.designReviews.clearParts(project, keys, await approvedWith(deps, project, keys));
  return { ok: true, value: undefined };
}
