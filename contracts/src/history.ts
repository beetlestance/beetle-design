/* A comment's history: what was done with it after it was made, oldest first. It is kept inside the
   stored comment. A comment from before histories were kept has none; what is known of it is read
   from its latest fix, reopening and resolution. Pure; the page and the server share it. */

export const historyLimit = 200;

export interface HistoryStep {
  kind: 'fixed' | 'reopened' | 'replied' | 'resolved';
  /** Of a reply whose sender chose one. */
  id?: string;
  at?: string;
  by?: string;
  /** A fix's note, what is still wrong, or a reply. */
  text?: string;
  /** The version (a design) or revision (screenshots) a fix is in. */
  version?: string;
  revision?: string;
}

/** What a history is read from: a comment of a design or of screenshots. */
export interface Historied<S extends HistoryStep = HistoryStep> {
  history?: readonly S[];
  resolution?: { note: string; at?: string; by?: string; version?: string; revision?: string };
  reopenedAt?: string;
  reopenedBy?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

const stamps = (at: string | undefined, by: string | undefined) => ({
  ...(at !== undefined && { at }),
  ...(by !== undefined && { by }),
});

function knownFix({ resolution }: Historied): HistoryStep[] {
  if (!resolution) return [];
  const { note, at, by, version, revision } = resolution;
  const where = { ...(version !== undefined && { version }), ...(revision !== undefined && { revision }) };
  return [{ kind: 'fixed', text: note, ...stamps(at, by), ...where }];
}

/** The last fix, reopening and resolution, in the order they were made. */
function knownSteps(comment: Historied): HistoryStep[] {
  const { reopenedAt, reopenedBy, resolvedAt, resolvedBy } = comment;
  const fixed = knownFix(comment);
  const reopened: HistoryStep[] = reopenedAt ? [{ kind: 'reopened', ...stamps(reopenedAt, reopenedBy) }] : [];
  const resolved: HistoryStep[] = resolvedAt ? [{ kind: 'resolved', ...stamps(resolvedAt, resolvedBy) }] : [];
  const fixedSince = (fixed[0]?.at ?? '') > (reopenedAt ?? '') && reopened.length > 0;
  return [...(fixedSince ? [...reopened, ...fixed] : [...fixed, ...reopened]), ...resolved];
}

export function historyOf<S extends HistoryStep>(comment: Historied<S>): readonly S[] {
  return comment.history ?? (knownSteps(comment) as S[]);
}

/** The history with these steps added; past the limit the oldest are left out. */
export const withSteps = <S extends HistoryStep>(comment: Historied<S>, ...steps: S[]): S[] =>
  [...historyOf(comment), ...steps].slice(-historyLimit);

/** Whether the history has no room for this many replies. */
export const repliesFull = (comment: Historied, adding = 1): boolean =>
  historyOf(comment).length + adding > historyLimit;

/** A reply, or the words of a reopening, by the kind of its step and when it was made. Steps have no
    id, and the oldest are left out, so a place in the history does not name one. */
export interface ReplyRef {
  kind: 'replied' | 'reopened';
  at: string;
}

/** Whether a step holds words its writer may change: a reply, or what was said to be still wrong. */
export const hasOwnWords = (step: HistoryStep): boolean =>
  step.kind === 'replied' || (step.kind === 'reopened' && step.text !== undefined);

/** Where in the history the steps are that `ref` names and `by` wrote. More than one cannot be told
    apart, so none of them may be changed. */
export const repliesNamed = (comment: Historied, ref: ReplyRef, by: string): number[] =>
  historyOf(comment).flatMap((step, i) =>
    hasOwnWords(step) && step.kind === ref.kind && step.at === ref.at && step.by === by ? [i] : [],
  );

/** The history with the words of one step changed, and nothing else. */
export const withWords = <S extends HistoryStep>(comment: Historied<S>, index: number, text: string): S[] =>
  historyOf(comment).map((step, i) => (i === index ? { ...step, text } : step));
