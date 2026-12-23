/* Comments and decisions on a design (D2 step 4): where a comment may be pinned, and how its status
   moves (the rules of docs/system/review.md, per item). Pure: the caller reads and stores. */
import {
  checkDesignStates,
  type DesignComment,
  type DesignCommentRequest,
  type DesignDecision,
} from '@beetle-design/contracts';
import { elementsOf } from './design-html.js';
import type { DesignProblem } from './design.js';
import type { Actor } from './review.js';

export const designReviewLimits = { comments: 50_000 } as const;

/** The screen's state ids in a version's files; undefined for a screen it does not have. */
export function statesOf(files: ReadonlyMap<string, string>, screen: string): string[] | undefined {
  const states = checkDesignStates(JSON.parse(files.get('states.json') ?? 'null'));
  if (!states.ok || !Object.hasOwn(states.value.screens, screen)) return undefined;
  return states.value.screens[screen]?.states.map((s) => s.id);
}

function elementProblem(files: ReadonlyMap<string, string>, comment: DesignCommentRequest): DesignProblem | undefined {
  const { file, id } = comment.element;
  const problem = (message: string) => ({ path: file, message });
  if (file.startsWith('screens/') && file !== `screens/${comment.screen}.html`)
    return problem(`is not screen ${comment.screen} or a component`);
  const text = files.get(file);
  if (text === undefined) return problem('is not in this version');
  return elementsOf(text).some((e) => e.id === id) ? undefined : problem(`has no element ${id} in this version`);
}

/** Why a comment cannot be pinned where it says, in the files of its version. */
export function anchorProblems(files: ReadonlyMap<string, string>, comment: DesignCommentRequest): DesignProblem[] {
  const states = statesOf(files, comment.screen);
  if (!states) return [{ path: 'states.json', message: `has no screen ${comment.screen}` }];
  const problems: DesignProblem[] = [];
  if (!states.includes(comment.state))
    problems.push({ path: 'states.json', message: `screen ${comment.screen} has no state ${comment.state}` });
  const element = elementProblem(files, comment);
  if (element) problems.push(element);
  return problems;
}

export type CommentStep = { kind: 'fix'; note: string; version: string } | { kind: 'resolve' } | { kind: 'reopen' };

/** Who may take each step, and from which statuses. */
export const commentSteps = {
  fix: { role: 'agent', from: ['open', 'reopened'], to: 'marked fixed' },
  resolve: { role: 'reviewer', from: ['fixed'], to: 'resolved' },
  reopen: { role: 'reviewer', from: ['fixed'], to: 'reopened' },
} as const satisfies Record<CommentStep['kind'], { role: Actor['role']; from: DesignComment['status'][]; to: string }>;

/** The comment after a step; undefined when its status does not allow the step. */
export function stepComment(
  comment: DesignComment,
  step: CommentStep,
  by: string,
  at: string,
): DesignComment | undefined {
  const from: readonly string[] = commentSteps[step.kind].from;
  if (!from.includes(comment.status)) return undefined;
  if (step.kind === 'fix')
    return { ...comment, status: 'fixed', resolution: { note: step.note, version: step.version, at, by } };
  if (step.kind === 'resolve') return { ...comment, status: 'resolved', resolvedAt: at, resolvedBy: by };
  return { ...comment, status: 'reopened' };
}

/** Every actor the comments and decisions name. */
export function reviewActors(comments: readonly DesignComment[], decisions: readonly DesignDecision[]): Set<string> {
  const actors = new Set(decisions.map((d) => d.decidedBy));
  for (const comment of comments)
    for (const actor of [comment.by, comment.resolution?.by, comment.resolvedBy]) if (actor) actors.add(actor);
  return actors;
}
