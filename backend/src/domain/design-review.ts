/* Comments and decisions on a design (D2 step 4): where a comment may be pinned and where it is
   now, how its status moves and what its author may change (docs/system/review.md, per item).
   Pure: the caller reads and stores. */
import { flatOf } from '@beetle-design/contracts/folders';
import {
  onAScreen,
  repliesFull,
  repliesNamed,
  withSteps,
  withWords,
  type DesignComment,
  type DesignDecision,
  type DesignFixRequest,
  type DesignReviewResponse,
  type DesignSorted,
  type DesignSortRequest,
  type ReplyRef,
} from '@beetle-design/contracts';
import { elementsOf } from './design-html.js';
import { partsOf } from './handoff-parts.js';
import type { DesignProblem } from './design.js';
import { motionNames, MOTIONS_FILE } from './motions.js';
import type { Actor } from './review.js';
import { reviewStatus, screenStatus, type ReviewStatus } from './review-status.js';
import { styleProblem, type StyleSpot } from './style-comments.js';

export const designReviewLimits = { comments: 50_000, sorted: 5000 } as const;

/** The screen's state ids in a version's files; undefined for a screen it does not have. */
export function statesOf(files: ReadonlyMap<string, string>, screen: string): string[] | undefined {
  const states = screenStatesIn(flatOf(files).get('states.json')).get(screen);
  return states && [...states];
}

/** A screen, one of its states and an element: what a comment is pinned to, or a fix points at.
    With `component`, the comment is on that component: the screen and state say only where the
    drawing it was made on took its content from; with `style`, on the Stylesheet, and they say only
    where it was made from. */
export interface Spot {
  screen?: string | undefined;
  state?: string | undefined;
  element: { file: string; id: string };
  component?: string | undefined;
  style?: StyleSpot | undefined;
}

export const componentFile = (name: string): string => `components/${name}.html`;

/** Where a comment is now: where its fix says the answer is, else where it was made. One on the
    Stylesheet stays on its token or motion. */
export const spotOf = (comment: DesignComment): Spot =>
  comment.style ? comment : (comment.resolution?.place ?? comment);

function elementProblem(files: ReadonlyMap<string, string>, comment: Spot): DesignProblem | undefined {
  const { file, id } = comment.element;
  const problem = (message: string) => ({ path: file, message });
  const { component } = comment;
  if (component !== undefined && file !== componentFile(component))
    return problem(`is not the file of component ${component}, which the comment is on`);
  if (file.startsWith('screens/') && file !== `screens/${comment.screen}.html`)
    return problem(`is not screen ${comment.screen} or a component`);
  const text = flatOf(files).get(file);
  if (text === undefined) return problem('is not in this version');
  if (elementsOf(text).some((e) => e.id === id)) return undefined;
  // In a screen, also what its components draw.
  if (file.startsWith('screens/') && partsOf(files, comment.screen ?? '').addresses.has(id)) return undefined;
  return problem(`has no element ${id} in this version`);
}

/** Why a comment cannot be pinned where it says, in the files of its version. */
/** The screen and state it names are in the version. One on a component or the Stylesheet may name
    none, as in a design without screens. */
function placeProblems(files: ReadonlyMap<string, string>, comment: Spot): DesignProblem[] {
  const { screen, state, component, style } = comment;
  const say = (message: string) => [{ path: 'states.json', message }];
  if (screen === undefined)
    return onAScreen({ component, style }) ? say('a comment on a screen names the screen and state') : [];
  const states = statesOf(files, screen);
  if (!states) return say(`has no screen ${screen}`);
  return states.includes(state ?? '') ? [] : say(`screen ${screen} has no state ${state}`);
}

export function anchorProblems(files: ReadonlyMap<string, string>, comment: Spot): DesignProblem[] {
  const problems = placeProblems(files, comment);
  if (problems[0]?.message.startsWith('has no screen')) return problems;
  const element = comment.style
    ? styleProblem(files, comment.style, comment.element.file)
    : elementProblem(files, comment);
  if (element) problems.push(element);
  if (comment.style && comment.component !== undefined)
    problems.push({ path: '/', message: 'a comment is on a component or on the stylesheet, not both' });
  return problems;
}

const NO_MOVE_OFF_SCREENS =
  'a comment on a component or the stylesheet takes no move: a move is between screens, so send one of the two';

/** Why a comment cannot keep the move it says: each end is a screen and state of the version, the
    comment is on the screen arrived at, and the motion is one of the design's. */
export function moveProblems(
  files: ReadonlyMap<string, string>,
  { screen, move, component, style }: Pick<DesignComment, 'screen' | 'move' | 'component' | 'style'>,
): DesignProblem[] {
  if (!move) return [];
  if (!onAScreen({ component, style })) return [{ path: '/', message: NO_MOVE_OFF_SCREENS }];
  const problems: DesignProblem[] = [];
  const say = (path: string, message: string) => problems.push({ path, message });
  for (const at of [move.from, move.to])
    if (!statesOf(files, at.screen)?.includes(at.state))
      say('states.json', `has no state ${at.state} of screen ${at.screen}, which the move names`);
  if (move.to.screen !== screen) say('/', `the move goes to screen ${move.to.screen}, not to ${screen}`);
  if (move.motion !== undefined && !motionNames(files).includes(move.motion))
    say(MOTIONS_FILE, `has no motion ${move.motion}, which the move names`);
  return problems;
}

export type CommentStep =
  | ({ kind: 'fix' } & DesignFixRequest)
  | { kind: 'resolve' }
  | { kind: 'reopen'; text?: string }
  | { kind: 'reply'; text: string; id?: string | undefined }
  | { kind: 'edit'; text: string }
  /** `of`: the kind of the history step whose words change, made `at`. */
  | { kind: 'editReply'; of: ReplyRef['kind']; at: string; text: string };

const unfixed: readonly DesignComment['status'][] = ['open', 'reopened'];

export const isUnfixed = (comment: DesignComment): boolean => unfixed.includes(comment.status);

/** Who may take each step, from which statuses: a fix needs a writer that may fix; only the author
    edits or deletes a comment that is not yet fixed, and the author or an Admin resolves it. Anyone
    who comments replies, until it is resolved. */
export const commentSteps = {
  fix: 'marked fixed',
  resolve: 'resolved',
  reopen: 'reopened',
  reply: 'replied to',
  edit: 'edited',
  editReply: 'reworded',
} as const satisfies Record<CommentStep['kind'], string>;

type Writer = Pick<Actor, 'name' | 'settles'>;

const allowed: Record<CommentStep['kind'], (comment: DesignComment, by: Writer) => boolean> = {
  fix: isUnfixed,
  resolve: (c, by) => c.status === 'fixed' || (isUnfixed(c) && (by.settles || c.by === by.name)),
  reopen: (c) => c.status === 'fixed',
  reply: (c) => c.status !== 'resolved' && !repliesFull(c),
  edit: (c, by) => isUnfixed(c) && c.by === by.name,
  // Which reply, and whose it is, is checked where it is changed.
  editReply: (c) => c.status !== 'resolved',
};

/** Only the author edits or deletes, and only while the comment is not fixed or resolved. */
export const mayRewrite = allowed.edit;

type Entry = NonNullable<DesignComment['history']>[number];
type Said = Pick<Entry, 'at' | 'by'>;

/** What the step changes of the comment, and what its history keeps of it. */
function taken(
  step: Exclude<CommentStep, { kind: 'edit' | 'editReply' }>,
  said: Said,
): [Partial<DesignComment>, Entry] {
  const { at, by } = said;
  if (step.kind === 'reply')
    return [{}, { kind: 'replied', ...said, text: step.text, ...(step.id !== undefined && { id: step.id }) }];
  if (step.kind === 'resolve')
    return [
      { status: 'resolved', resolvedAt: at, resolvedBy: by },
      { kind: 'resolved', ...said },
    ];
  if (step.kind === 'reopen')
    return [
      { status: 'reopened', reopenedAt: at, reopenedBy: by },
      { kind: 'reopened', ...said, ...(step.text !== undefined && { text: step.text }) },
    ];
  const { note, version, place } = step;
  return [
    { status: 'fixed', resolution: { note, version, at, by, ...(place && { place }) } },
    { kind: 'fixed', ...said, text: note, version },
  ];
}

/** The comment with one reply of the writer's reworded; its status, its other steps and everything
    else stay. Undefined unless exactly one step of theirs is the one named. */
function reworded(
  comment: DesignComment,
  { of, at, text }: Extract<CommentStep, { kind: 'editReply' }>,
  writer: Writer,
): DesignComment | undefined {
  const [index, other] = repliesNamed(comment, { kind: of, at }, writer.name);
  if (index === undefined || other !== undefined) return undefined;
  return { ...comment, history: withWords<Entry>(comment, index, text) };
}

/** The reply saved under this id. */
export const replyWith = (comment: DesignComment, id: string | undefined): Entry | undefined =>
  id === undefined ? undefined : comment.history?.find((step) => step.id === id);

/** The comment after a step; undefined when the step is not this writer's to take now. */
export function stepComment(
  comment: DesignComment,
  step: CommentStep,
  writer: Writer,
  at: string,
): DesignComment | undefined {
  // A reply sent again after a lost answer is there already, whatever has happened to the comment since.
  const sent = step.kind === 'reply' ? replyWith(comment, step.id) : undefined;
  if (sent) return sent.by === writer.name ? comment : undefined;
  if (!allowed[step.kind](comment, writer)) return undefined;
  if (step.kind === 'edit') return { ...comment, text: step.text };
  if (step.kind === 'editReply') return reworded(comment, step, writer);
  const [changes, entry] = taken(step, { at, by: writer.name });
  return { ...comment, ...changes, history: withSteps<Entry>(comment, entry) };
}

/** A comment on a component needs only the component: a fix may name another element of its file. */
function componentMissing(elements: (name: string) => { has: (id: string) => boolean }, comment: DesignComment) {
  const fixed = comment.resolution?.place?.element;
  const at = fixed?.file === comment.element.file ? fixed : comment.element;
  return elements(at.file).has(at.id) ? undefined : ('element' as const);
}

/** What a comment's place lacks in these files: its whole screen, or only the element. `elements`
    are a file's ids, `drawn` the addresses a screen draws. */
export function missingIn(
  screens: ReadonlySet<string>,
  {
    elements,
    drawn,
    styled,
  }: Record<'elements' | 'drawn', (name: string) => { has: (id: string) => boolean }> & {
    styled: (style: StyleSpot) => boolean;
  },
  comment: DesignComment,
): 'screen' | 'element' | undefined {
  if (comment.style) return styled(comment.style) ? undefined : 'element';
  if (comment.component !== undefined) return componentMissing(elements, comment);
  const { screen = '', element } = spotOf(comment);
  if (!screens.has(screen)) return 'screen';
  if (elements(element.file).has(element.id)) return undefined;
  return element.file === `screens/${screen}.html` && drawn(screen).has(element.id) ? undefined : 'element';
}

/** Whether a comment counts on a screen: it was made there, or its fix says the answer is there now.
    Both, so that an agent naming another place never brings an approval back. One on a component or
    the Stylesheet counts on no screen. */
export const onScreen = (comment: DesignComment, screen: string): boolean =>
  onAScreen(comment) && (comment.screen === screen || spotOf(comment).screen === screen);

/** Each screen's state ids, as a version's states.json has them. */
export type ScreenStates = ReadonlyMap<string, readonly string[]>;

export function screenStatesIn(statesJson: string | undefined): ScreenStates {
  const { screens = {} } = JSON.parse(statesJson ?? '{}') as {
    screens?: Record<string, { states?: { id: string }[] }>;
  };
  return new Map(Object.entries(screens).map(([id, { states = [] }]) => [id, states.map((s) => s.id)]));
}

export const stateKey = (screen: string, state: string): string => `${screen}/${state}`;

export type StateDecision = DesignDecision & { state: string };

const ofState = (d: DesignDecision): d is StateDecision => d.state !== undefined;

/** One decision for each decided state: its own, else the whole screen's, which covers the states
    the screen had at the version decided. `had` answers those. */
export function decisionsByState(
  decisions: readonly DesignDecision[],
  had: (whole: DesignDecision) => readonly string[],
): StateDecision[] {
  const each = decisions.filter(ofState);
  const taken = new Set(each.map((d) => stateKey(d.screen, d.state)));
  const covered = decisions
    .filter((d) => !ofState(d))
    .flatMap((whole) => had(whole).map((state) => ({ ...whole, state })));
  return [...each, ...covered.filter((d) => !taken.has(stateKey(d.screen, d.state)))];
}

/** Whether a comment counts on a state: as for a screen, where it was made and where its fix says
    the answer is. */
export const onState = (comment: DesignComment, screen: string, state: string): boolean =>
  onAScreen(comment) && [comment, spotOf(comment)].some((at) => at.screen === screen && at.state === state);

const newestOf = (decisions: readonly StateDecision[]) =>
  [...decisions].sort((a, b) => b.decidedAt.localeCompare(a.decidedAt))[0];

/** A screen's states, each from its own decision and comments. A comment on a state the screen no
    longer has ends no state's approval; it is held against the screen's newest one. */
function standingOf(
  screen: string,
  states: readonly string[],
  comments: readonly DesignComment[],
  decisions: readonly StateDecision[],
) {
  const mine = decisions.filter((d) => d.screen === screen);
  const said = comments.filter((c) => onScreen(c, screen));
  const each = states.map((state): [string, ReviewStatus] => [
    state,
    reviewStatus(
      mine.find((d) => d.state === state),
      said.filter((c) => onState(c, screen, state)),
    ),
  ]);
  const left = said.filter((c) => !states.some((state) => onState(c, screen, state)));
  const orphaned = left.length ? [reviewStatus(newestOf(mine), left)] : [];
  return { status: screenStatus([...each.map(([, status]) => status), ...orphaned]), each };
}

/** Each screen's status and each of its states', from the decisions that hold. */
export function screenStandings(
  screens: ScreenStates,
  comments: readonly DesignComment[],
  decisions: readonly StateDecision[],
): Pick<DesignReviewResponse, 'statuses' | 'stateStatuses'> {
  const all = [...screens].map(
    ([screen, states]) => [screen, standingOf(screen, states, comments, decisions)] as const,
  );
  return {
    statuses: Object.fromEntries(all.map(([screen, { status }]) => [screen, status])),
    stateStatuses: Object.fromEntries(all.map(([screen, { each }]) => [screen, Object.fromEntries(each)])),
  };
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
  const schema: unknown = JSON.parse(files.get('content.schema.json') ?? 'null');
  const unknown = [field, ...(request.also ?? []).map((a) => a.field)].find((f) => !fieldSchema(schema, f));
  if (unknown !== undefined) return [{ path: 'content.schema.json', message: `has no field ${unknown}` }];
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
    for (const actor of [
      comment.by,
      comment.resolution?.by,
      comment.reopenedBy,
      comment.resolvedBy,
      ...(comment.history ?? []).map((step) => step.by),
    ])
      if (actor) actors.add(actor);
  return actors;
}
