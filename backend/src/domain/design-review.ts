/* Comments and decisions on a design (D2 step 4): where a comment may be pinned, and how its status
   moves (the rules of docs/system/review.md, per item). Pure: the caller reads and stores. */
import {
  checkDesignStates,
  type DesignComment,
  type DesignCommentRequest,
  type DesignDecision,
  type DesignSorted,
  type DesignSortRequest,
} from '@beetle-design/contracts';
import { elementsOf } from './design-html.js';
import type { DesignProblem } from './design.js';

export const designReviewLimits = { comments: 50_000, sorted: 5000 } as const;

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

/** From which statuses each step is taken; a fix needs a writer that may fix. */
export const commentSteps = {
  fix: { from: ['open', 'reopened'], to: 'marked fixed' },
  resolve: { from: ['fixed'], to: 'resolved' },
  reopen: { from: ['fixed'], to: 'reopened' },
} as const satisfies Record<CommentStep['kind'], { from: DesignComment['status'][]; to: string }>;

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

const own = (o: unknown, key: string): unknown =>
  typeof o === 'object' && o !== null && Object.hasOwn(o, key) ? (o as Record<string, unknown>)[key] : undefined;

/** A field's own schema in content.schema.json: a dotted key, through a list's rows. */
export function fieldSchema(schema: unknown, field: string): Record<string, unknown> | undefined {
  const found = field.split('.').reduce<unknown>((at, part) => {
    const inside = own(at, 'items') ?? at;
    return own(own(inside, 'properties'), part);
  }, schema);
  return typeof found === 'object' && found !== null ? (found as Record<string, unknown>) : undefined;
}

/** Why a break cannot be sorted as asked, in the files of its version. */
export function sortProblems(files: ReadonlyMap<string, string>, request: DesignSortRequest): DesignProblem[] {
  const { screen, field, choice, comment } = request;
  if (!statesOf(files, screen)) return [{ path: 'states.json', message: `has no screen ${screen}` }];
  if (!fieldSchema(JSON.parse(files.get('content.schema.json') ?? 'null'), field))
    return [{ path: 'content.schema.json', message: `has no field ${field}` }];
  if (choice === 'bug') return comment === undefined ? [{ path: '/', message: 'a bug needs its comment' }] : [];
  return comment === undefined ? [] : [{ path: '/', message: 'only a bug has a comment' }];
}

/** Every actor the comments, decisions and sorted breaks name. */
export function reviewActors(
  comments: readonly DesignComment[],
  decisions: readonly DesignDecision[],
  sorted: readonly DesignSorted[],
): Set<string> {
  const actors = new Set([...decisions.map((d) => d.decidedBy), ...sorted.map((s) => s.by)]);
  for (const comment of comments)
    for (const actor of [comment.by, comment.resolution?.by, comment.resolvedBy]) if (actor) actors.add(actor);
  return actors;
}
