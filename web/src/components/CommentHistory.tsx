/* What was done with a comment since it was made: fixes, reopenings, replies and its resolving,
   oldest first. With more than two, the earlier ones fold. Used by the comments of a design and of
   screenshots. A writer rewords its own replies while the comment is not resolved. */
import {
  hasOwnWords,
  historyOf,
  repliesNamed,
  type Historied,
  type HistoryStep,
  type ReplyRef,
} from '@beetle-design/contracts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { personOf, type People } from '../app/people.js';
import { when } from '../features/home/when.js';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';
import { CommentEdit } from './OwnComment.js';

/** The newest steps that are never folded. */
const SHOWN = 2;

export type CommentLike = Historied & { status: 'open' | 'fixed' | 'resolved' | 'reopened' };

/** The edit box of the comment's own words, among a comment's boxes. */
export const OWN_TEXT = 'text';

/** Which edit box is open on a comment: one at a time. */
export function useEditing() {
  const [open, setOpen] = useState<string>();
  /** Closes that box only: another may have been opened while it saved. */
  const done = (box: string) => setOpen((now) => (now === box ? undefined : now));
  return { open, setOpen, done };
}

/** Rewording one's own replies. */
export interface Rewording {
  editing: ReturnType<typeof useEditing>;
  you: string | undefined;
  saving: boolean;
  /** Calls `done` once saved. */
  onSave: (ref: ReplyRef, text: string, done: () => void) => void;
}

const boxOf = ({ kind, at }: ReplyRef) => `${kind} ${at}`;

/** How the step is named to be reworded; undefined when the reader may not reword it. */
function ownRef(comment: CommentLike, step: HistoryStep, you: string | undefined): ReplyRef | undefined {
  const { kind, at, by } = step;
  if (comment.status === 'resolved' || you === undefined || by !== you || at === undefined) return undefined;
  if ((kind !== 'replied' && kind !== 'reopened') || !hasOwnWords(step)) return undefined;
  const ref = { kind, at };
  return repliesNamed(comment, ref, you).length === 1 ? ref : undefined;
}

interface Said {
  people: People | undefined;
  /** The version a fix is in, as it is called here; undefined where versions have no names. */
  versionOf: (step: HistoryStep) => ReactNode;
  /** After the fix that stands, such as a way to see it. */
  fixLink?: ReactNode;
}

const nameOf = (people: People | undefined, step: HistoryStep) =>
  step.by === undefined ? undefined : personOf(people, step.by).name;

/** An agent has the last word on an unresolved comment: it waits for the person. */
const asks = ({ status }: CommentLike, step: HistoryStep, last: boolean, people: People | undefined) =>
  last && step.kind === 'replied' && status !== 'resolved' && personOf(people, step.by).kind === 'agent';

function Text({ said }: { said: string | undefined }) {
  return said === undefined ? null : <span className="cm-said">{said}</span>;
}

/** The fix the comment stands on now. */
function Fix({ step, people, versionOf, fixLink }: Said & { step: HistoryStep }) {
  const version = versionOf(step);
  const by = nameOf(people, step);
  return (
    <p className="cm-res">
      Fixed{version ? <> in {version}</> : null}
      {by === undefined ? ':' : ' by '}
      {by !== undefined && <b>{by}:</b>} <Text said={step.text} />
      {fixLink}
    </p>
  );
}

interface LineProps {
  head: string;
  version?: ReactNode;
  step: HistoryStep;
  /** After the words, such as a way to edit them. */
  tail?: ReactNode;
}

/** "Priya reopened", and with words to follow, a colon. */
function Line({ head, version, step, tail }: LineProps) {
  const colon = step.text === undefined ? '' : ':';
  const [before = '', after] = head.split('{version}');
  return (
    <p className="cm-res">
      <b>
        {before}
        {after !== undefined && version}
        {after}
        {colon}
      </b>{' '}
      <Text said={step.text} />
      {tail}
    </p>
  );
}

/** The writer's own words: the line with its way to edit them, or the box they are changed in. */
function OwnLine({ head, step, target, words }: LineProps & { target: ReplyRef; words: Rewording }) {
  const { editing, saving, onSave } = words;
  const box = boxOf(target);
  const open = editing.open === box;
  const pencil = useRef<HTMLButtonElement>(null);
  const was = useRef(open);
  // Focus returns to the pencil, unless it has already gone on to another box.
  useEffect(() => {
    if (was.current && !open && document.activeElement === document.body) pencil.current?.focus();
    was.current = open;
  }, [open]);
  if (open)
    return (
      <CommentEdit
        label="Reply text"
        text={step.text ?? ''}
        saving={saving}
        onSave={(text, done) => onSave(target, text, done)}
        onDone={() => editing.done(box)}
      />
    );
  const edit = (
    <button
      ref={pencil}
      type="button"
      className="icon-btn cm-reword"
      aria-label="Edit reply"
      {...tip('Edit')}
      onClick={() => editing.setOpen(box)}
    >
      <Icon name="edit" />
    </button>
  );
  return <Line head={head} step={step} tail={edit} />;
}

type StepProps = Said & {
  step: HistoryStep;
  asking: boolean;
  target: ReplyRef | undefined;
  words?: Rewording | undefined;
};

function Step({ step, asking, target, words, ...said }: StepProps) {
  const by = nameOf(said.people, step);
  if (step.kind === 'resolved') {
    if (by === undefined) return null;
    const on = step.at === undefined ? '' : `, ${when.format(new Date(step.at))}`;
    return <p className="cm-res">{`Resolved by ${by}${on}.`}</p>;
  }
  if (step.kind === 'fixed') {
    const version = said.versionOf(step);
    const head = `Fixed${version ? ' in {version}' : ''}${by === undefined ? '' : ` by ${by}`}`;
    return <Line head={head} version={version} step={step} />;
  }
  return <Words by={by} step={step} asking={asking} target={target} words={words} />;
}

/** A reply, or a reopening: the writer's words, which it may reword. */
function Words({ by, step, asking, target, words }: Omit<StepProps, keyof Said> & { by: string | undefined }) {
  const did = step.kind === 'reopened' ? 'reopened' : asking ? 'asks, waiting for your answer' : 'replied';
  const head = `${by ?? 'Owner'} ${did}`;
  if (target && words) return <OwnLine head={head} step={step} target={target} words={words} />;
  return <Line head={head} step={step} />;
}

/** `words` is left out for a reader who writes nothing. */
export function CommentHistory({
  comment,
  words,
  ...said
}: Said & { comment: CommentLike; words?: Rewording | undefined }) {
  const [all, setAll] = useState(false);
  const steps = historyOf(comment);
  const stands = comment.status === 'fixed' || comment.status === 'resolved';
  // A fix reopened since no longer stands, also on a comment resolved afterwards.
  const judged = steps.findLastIndex((step) => step.kind === 'fixed' || step.kind === 'reopened');
  const current = stands && steps[judged]?.kind === 'fixed' ? judged : -1;
  const folded = Math.max(0, steps.length - SHOWN);
  return (
    <>
      {folded > 0 && (
        <button type="button" className="cm-fold cm-earlier" aria-expanded={all} onClick={() => setAll(!all)}>
          <Icon name={all ? 'down' : 'next'} />
          {all ? 'Hide earlier' : `${folded} earlier`}
        </button>
      )}
      {steps.map((step, i) => {
        const target = words && ownRef(comment, step, words.you);
        // A reply being edited stays in sight when the earlier ones fold.
        const edited = target !== undefined && words?.editing.open === boxOf(target);
        if (!all && i < folded && !edited) return null;
        // Steps are only ever added, and the oldest left out past the limit.
        const key = `${step.kind} ${step.at ?? ''} ${i}`;
        if (i === current) return <Fix key={key} step={step} {...said} />;
        const asking = asks(comment, step, i === steps.length - 1, said.people);
        return <Step key={key} step={step} asking={asking} target={target} words={words} {...said} />;
      })}
    </>
  );
}
