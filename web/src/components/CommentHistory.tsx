/* What was done with a comment since it was made: fixes, reopenings, replies and its resolving,
   oldest first. With more than two, the earlier ones fold. Used by the comments of a design and of
   screenshots. */
import { historyOf, type Historied, type HistoryStep } from '@beetle-design/contracts';
import { useState, type ReactNode } from 'react';
import { personOf, type People } from '../app/people.js';
import { when } from '../features/home/when.js';
import { Icon } from './Icon.js';

/** The newest steps that are never folded. */
const SHOWN = 2;

export type CommentLike = Historied & { status: 'open' | 'fixed' | 'resolved' | 'reopened' };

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

/** "Priya reopened", and with words to follow, a colon. */
function Line({ head, version, step }: { head: string; version?: ReactNode; step: HistoryStep }) {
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
    </p>
  );
}

function Step({ step, asking, ...said }: Said & { step: HistoryStep; asking: boolean }) {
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
  const did = step.kind === 'reopened' ? 'reopened' : asking ? 'asks, waiting for your answer' : 'replied';
  return <Line head={`${by ?? 'Owner'} ${did}`} step={step} />;
}

export function CommentHistory({ comment, ...said }: Said & { comment: CommentLike }) {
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
        <button type="button" className="cm-fold" aria-expanded={all} onClick={() => setAll(!all)}>
          <Icon name={all ? 'down' : 'next'} />
          {all ? 'Hide earlier' : `${folded} earlier`}
        </button>
      )}
      {steps.map((step, i) => {
        if (!all && i < folded) return null;
        // Steps are only ever added, and the oldest left out past the limit.
        const key = `${step.kind} ${step.at ?? ''} ${i}`;
        if (i === current) return <Fix key={key} step={step} {...said} />;
        const asking = asks(comment, step, i === steps.length - 1, said.people);
        return <Step key={key} step={step} asking={asking} {...said} />;
      })}
    </>
  );
}
