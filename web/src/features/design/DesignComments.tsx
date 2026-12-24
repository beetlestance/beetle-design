/* The comments panel of a design's Review (`t`): the screen's decision and its comments, numbered
   as their pins are, with Resolve and Reopen on fixed ones, and the way to the other screens'. */
import { useEffect, useId, useRef } from 'react';
import type { DesignComment } from '@beetle-design/contracts';
import { personOf } from '../../app/people.js';
import { Who } from '../../components/Avatar.js';
import { tip } from '../../components/HoverLabel.js';
import { when } from '../home/when.js';
import { decisionLine } from './decision.js';
import { percent, tagOf } from './elements.js';
import { useChangedSince } from './handoff/data.js';
import { someOf } from './handoff/words.js';
import { titleOf } from './model.js';
import { isOpen, type Reviewing } from './useReviewing.js';
import { labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const STATUS = { open: 'Open', fixed: 'Fixed', resolved: 'Resolved', reopened: 'Reopened' } as const;

function Resolution({ workspace, comment: c, reviewing }: ItemProps) {
  if (!c.resolution) return null;
  const { versions } = workspace.answer;
  // A direction's checkpoints have no names to say.
  const fixedIn = workspace.direction ? '' : ` in ${labelOfId(versions, c.resolution.version)}`;
  const resolver = c.status === 'resolved' && c.resolvedBy && personOf(reviewing.people, c.resolvedBy).name;
  return (
    <p className="cm-res">
      Fixed{fixedIn} by <b>{personOf(reviewing.people, c.resolution.by).name}</b>: {c.resolution.note}
      {resolver && ` Resolved by ${resolver}.`}
    </p>
  );
}

function Where({ workspace, comment: c }: ItemProps) {
  const { file, id, fx, fy } = c.element;
  const tag = tagOf(workspace.design, c.element);
  return (
    <dl className="dz-where">
      <dt>Pinned to</dt>
      <dd>
        <code>el:{id}</code> {tag ?? 'not in this version'}
      </dd>
      <dt>Offset</dt>
      <dd>
        {percent(fx)} % across, {percent(fy)} % down the element
      </dd>
      <dt>Screen</dt>
      <dd>
        {titleOf(c.screen)} · {file}
      </dd>
      {c.look.browser && (
        <>
          <dt>Seen in</dt>
          <dd>{c.look.browser}</dd>
        </>
      )}
    </dl>
  );
}

interface ItemProps {
  workspace: ReadyWorkspace;
  comment: DesignComment;
  reviewing: Reviewing;
}

function Moves({ comment: c, reviewing }: ItemProps) {
  if (c.status !== 'fixed' || reviewing.readOnly) return null;
  const { move, saving } = reviewing.writes;
  return (
    <div className="cm-acts">
      <button
        type="button"
        className="btn"
        disabled={saving}
        onClick={() => move.mutate({ id: c.id, step: 'resolve' })}
      >
        Resolve
      </button>
      <button
        type="button"
        className="btn ghost"
        disabled={saving}
        onClick={() => move.mutate({ id: c.id, step: 'reopen' })}
      >
        Reopen
      </button>
    </div>
  );
}

function Item(props: ItemProps & { n: number }) {
  const { workspace, comment: c, reviewing, n } = props;
  const selected = reviewing.selected === c.id;
  const ref = useRef<HTMLLIElement>(null);
  const textId = useId();
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  return (
    <li ref={ref} className={`cm st-${c.status}${selected ? ' is-linked' : ''}`}>
      <button
        type="button"
        className="cm-head dz-cm-head"
        aria-expanded={selected}
        aria-describedby={textId}
        onClick={() => reviewing.select(c)}
      >
        <span className="cm-n">
          <span className="sr-only">Comment </span>
          {n}
        </span>
        <span className="cm-status">{STATUS[c.status]}</span>
        <span className="dz-elid">el:{c.element.id}</span>
      </button>
      <p className="cm-text" id={textId}>
        {c.text}
      </p>
      <p className="cm-where">
        <Who person={personOf(reviewing.people, c.by)} />
        {` · ${when.format(new Date(c.at))}`}
        {!workspace.direction && ` · ${labelOfId(workspace.answer.versions, c.version)}`}
      </p>
      <Resolution {...props} />
      {selected && <Where {...props} />}
      <Moves {...props} />
    </li>
  );
}

function Decision({ workspace, reviewing }: { workspace: ReadyWorkspace; reviewing: Reviewing }) {
  const { decision, people, readOnly } = reviewing;
  const changed = useChangedSince(workspace.project, workspace.version, decision);
  if (!decision)
    return (
      <p className="cm-decision is-none">
        <span className="cm-dot" aria-hidden="true" />
        <span>Not decided yet.</span>
      </p>
    );
  return (
    <p className={`cm-decision is-${decision.decision}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>
        {decisionLine(decision, workspace.answer.versions, people)}
        {changed && (
          <span className="ho-since">
            Changed since: {someOf(changed)}.{!readOnly && ' Approve again to hand it off.'}
          </span>
        )}
      </span>
    </p>
  );
}

/** Where the other screens' comments start: an open one if there is one. */
function Others({ reviewing }: { reviewing: Reviewing }) {
  const { others } = reviewing;
  const first = others.find(isOpen) ?? others[0];
  if (!first) return null;
  return (
    <button type="button" className="btn ghost dz-others" onClick={() => reviewing.select(first)}>
      {others.length} on other screens
    </button>
  );
}

/** Under the head: whose comments these are, else the screen's decision; a direction takes none. */
function Standing(props: { workspace: ReadyWorkspace; reviewing: Reviewing; on: string | undefined }) {
  const { workspace, reviewing, on } = props;
  if (on !== undefined) return <p className="quiet">{on}</p>;
  if (workspace.direction) return null;
  return <Decision workspace={workspace} reviewing={reviewing} />;
}

export function DesignComments(props: {
  workspace: ReadyWorkspace;
  reviewing: Reviewing;
  /** Said under the head in place of the screen's decision: whose comments these are. */
  on?: string | undefined;
}) {
  const { workspace, reviewing, on } = props;
  const { mine, readOnly, writes, writing } = reviewing;
  const n = mine.length;
  return (
    <section className="rv-comments dz-comments" aria-label="Comments">
      <div className="thread-head">
        <h2>{n > 0 ? `Comments · ${n}` : 'Comments'}</h2>
        {reviewing.pin && (
          <button type="button" className="btn ghost" onClick={reviewing.newComment} {...tip('New comment (c)')}>
            New comment
          </button>
        )}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Hide comments"
          onClick={() => reviewing.setPanel('none')}
          {...tip('Hide comments (t)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <Standing workspace={workspace} reviewing={reviewing} on={on} />
      {writes.error && !writing.draft && (
        <p className="cm-check" role="alert">
          {writes.error.message}
        </p>
      )}
      {reviewing.failed ? (
        <p className="empty-note" role="alert">
          The comments could not be read.
        </p>
      ) : n === 0 ? (
        <p className="empty-note">
          {readOnly ? 'No comments on this screen.' : 'No comments on this screen. Press an element to pin one.'}
        </p>
      ) : (
        <ol className="cm-list">
          {mine.map((c, i) => (
            <Item key={c.id} workspace={workspace} comment={c} n={i + 1} reviewing={reviewing} />
          ))}
        </ol>
      )}
      <Others reviewing={reviewing} />
    </section>
  );
}
