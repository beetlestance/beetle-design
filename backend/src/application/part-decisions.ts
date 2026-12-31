/* Approving components, Stylesheet pages and Play's interactions at a named version, several in one
   go (a sheet of components is one action), and withdrawing it. States approved in the same action
   go back with them to what was decided before: they carry the same time. */
import {
  iconComponent,
  type DesignApprovalsRequest,
  type DesignApprovalsResponse,
  type DesignDecision,
  type DesignInteractionApproval,
  type DesignPartApproval,
} from '@beetle-design/contracts';
import { componentFile, coverOf, hasIcons, pageIds, partKey, pieceOf, type PartRef } from '../domain/design-units.js';
import type { DesignProblem } from '../domain/design.js';
import type { Files } from '../domain/handoff-parts.js';
import { newMemo, type Memo } from '../domain/screen-differs.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { stateLacking } from './design-decisions.js';
import { doesAt } from './interaction-approvals.js';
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

type Interactions = Pick<DesignApprovalsRequest, 'interactions'>;

const interactionsNamed = ({ interactions = [] }: Interactions) => [...new Set(interactions)];

/** The approvals of the interactions named, and what keeps one from being approved. */
function interactionsAsked(
  files: Files,
  key: string,
  request: Interactions,
  made: Omit<DesignInteractionApproval, 'kind' | 'name' | 'does'>,
) {
  const names = interactionsNamed(request);
  const does = names.length > 0 ? doesAt(key, files) : new Map<string, string>();
  const approvals: DesignInteractionApproval[] = [];
  const problems: DesignProblem[] = [];
  for (const name of names) {
    const found = does.get(name);
    if (found === undefined)
      problems.push({ path: '/interactions', message: `this version has no interaction ${name}` });
    else approvals.push({ kind: 'interaction', name, ...made, does: found });
  }
  return { approvals, problems };
}

/** What the answer says of an approval: not what an interaction did, which only the store keeps. */
const said = (approval: DesignPartApproval | DesignInteractionApproval) => {
  if (approval.kind !== 'interaction') return approval;
  const { kind, name, version, decidedAt, decidedBy } = approval;
  return { kind, name, version, decidedAt, decidedBy };
};

/** Approves every part, interaction and state named, or nothing at all. */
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
  if (parts.length + states.length + interactionsNamed(request).length === 0)
    return fail(400, 'invalid_request', 'Name the components, pages, interactions or states to approve.');
  const made = { version: request.version, decidedAt: deps.runtime.now().toISOString(), decidedBy: actor.name };
  const interactions = interactionsAsked(files, `${project}|${request.version}`, request, made);
  const problems = [
    ...parts.flatMap((ref) => lacking(files, ref, memo) ?? []),
    ...states.flatMap(({ screen, state }) => stateLacking(files, screen, state) ?? []),
    ...interactions.problems,
  ];
  if (problems.length > 0) return refused('decision_refused', problems);
  const approvals: (DesignPartApproval | DesignInteractionApproval)[] = [
    ...parts.map((ref) => ({ ...ref, ...made, ...(request.alone && { alone: true }) })),
    ...interactions.approvals,
  ];
  const decisions: DesignDecision[] = states.map((at) => ({ ...at, ...made, decision: 'approved' }));
  if ((await deps.designReviews.approveParts(project, approvals, decisions)) === 'missing') return missing();
  return { ok: true, value: { approvals: approvals.map(said) } };
}

const actionOf = ({ decidedAt, decidedBy }: { decidedAt: string; decidedBy: string }) => `${decidedAt} ${decidedBy}`;

/** Which decisions are of states approved in the same action as one of these parts. With interactions, as when a
    flow is approved, they go only once no interaction of that action is left. */
async function approvedWith(deps: DesignReviewDeps, project: string, keys: readonly string[]) {
  const { parts, interactions } = await deps.designReviews.read(project);
  const named = [...parts, ...interactions].filter((a) => keys.includes(partKey(a)));
  const actions = new Set(named.map(actionOf));
  for (const kept of interactions) if (!keys.includes(partKey(kept))) actions.delete(actionOf(kept));
  return (decision: DesignDecision) => decision.state !== undefined && actions.has(actionOf(decision));
}

/** Withdraws the approvals of every part and interaction named. The states approved in the same action
    have again what was decided of them before; one without an approval is left as it is. */
export async function clearDesignApprovals(
  deps: DesignReviewDeps,
  project: string,
  request: Pick<DesignApprovalsRequest, 'components' | 'pages' | 'interactions'>,
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  const interactions = interactionsNamed(request).map((name) => ({ kind: 'interaction', name }));
  const keys = [...partsNamed(request), ...interactions].map(partKey);
  if (keys.length === 0) return fail(400, 'invalid_request', 'Name the components, pages or interactions.');
  await deps.designReviews.clearParts(project, keys, await approvedWith(deps, project, keys));
  return { ok: true, value: undefined };
}
