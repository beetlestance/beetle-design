/* Findings' Sorted list: every break a person answered for, by whom, and Undo. */
import type { DesignComment, DesignSorted } from '@beetle-design/contracts';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useReadOnly } from '../../../app/account.js';
import { personOf } from '../../../app/people.js';
import { Icon } from '../../../components/Icon.js';
import { when } from '../../home/when.js';
import { useDesignReview, useReviewWrites } from '../reviewData.js';
import { carried, screenPath, useQueryChange } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { schemaOf } from '../breaking/store.js';
import { ANSWERS, endedBy } from './sorting.js';

/** The comment a bug became, by its number on the screen. */
function BugComment({
  workspace,
  entry,
  comments,
}: {
  workspace: ReadyWorkspace;
  entry: DesignSorted;
  comments: DesignComment[];
}) {
  const [params] = useSearchParams();
  const mine = comments.filter((c) => c.screen === entry.screen);
  const comment = mine.find((c) => c.id === entry.comment);
  if (!comment) return null;
  const to = carried(params, { panel: 'comments', comment: comment.id, state: comment.state });
  return (
    <>
      {' '}
      <Link to={screenPath(workspace.project, entry.screen) + to}>Comment {mine.indexOf(comment) + 1}</Link>,{' '}
      {comment.status}.
    </>
  );
}

function Row(props: {
  workspace: ReadyWorkspace;
  entry: DesignSorted;
  comments: DesignComment[];
  by: string;
  undo?: (() => void) | undefined;
}) {
  const { workspace, entry, comments, by, undo } = props;
  const { design } = workspace;
  const screen = design.screens.find((s) => s.id === entry.screen);
  const ended = endedBy(entry, schemaOf(design, screen, entry.field), comments);
  return (
    <li className="dz-sorted">
      <span className="dz-fmain">
        {screen?.title ?? entry.screen} <span>{entry.field}</span>
      </span>
      <span className="dz-fmsg">
        {entry.says}
        {entry.limit && ` ${entry.limit.name} ${entry.limit.value} would rule it out.`}
        <BugComment workspace={workspace} entry={entry} comments={comments} />
        {ended && <small>{ended}</small>}
      </span>
      <span className="dz-fwhere">
        {by} · {when.format(new Date(entry.at))}
        {entry.browser && <small>{entry.browser}</small>}
      </span>
      <span className="dz-badge">{ANSWERS[entry.choice]}</span>
      {undo && (
        <button type="button" className="btn ghost" onClick={undo}>
          Undo
          <span className="sr-only">
            : {screen?.title ?? entry.screen} {entry.field}
          </span>
        </button>
      )}
    </li>
  );
}

function List({ workspace, onUndone }: { workspace: ReadyWorkspace; onUndone: (field: string) => void }) {
  const { data } = useDesignReview(workspace.project);
  const { unsort, undo } = useReviewWrites(workspace.project);
  const readOnly = useReadOnly();
  return (
    <>
      <p className="dz-trylead">
        Left out of the findings. One is listed again when a smaller value breaks the page, when its field’s schema
        changes, or when a bug’s comment is resolved and it still breaks.
      </p>
      {unsort.error && <p role="alert">{unsort.error.message}</p>}
      <ul className="dz-sortedlist">
        {data?.sorted.map((entry) => (
          <Row
            key={entry.id}
            workspace={workspace}
            entry={entry}
            comments={data.comments}
            by={personOf(data.people, entry.by).name}
            undo={readOnly ? undefined : () => undo(entry.id, () => onUndone(entry.field))}
          />
        ))}
      </ul>
    </>
  );
}

export function SortedList({ workspace }: { workspace: ReadyWorkspace }) {
  const [params, change] = useQueryChange();
  const { data, error } = useDesignReview(workspace.project);
  const [said, setSaid] = useState('');
  const box = useRef<HTMLElement>(null);
  if (error && !data) return <p role="alert">What was sorted could not be read. {error.message}</p>;
  const count = data?.sorted.length ?? 0;
  const open = params.get('sorted') === '1';
  // The pressed Undo is gone with its row, and with the last one the list: the focus stays here.
  const undone = (field: string) => {
    setSaid(`${field} is listed again.`);
    box.current?.focus();
  };
  return (
    <section ref={box} aria-label="Sorted" tabIndex={-1}>
      <p className="sr-only" role="status">
        {said}
      </p>
      {count > 0 && (
        <h2>
          <button
            type="button"
            className="dz-fold"
            aria-expanded={open}
            onClick={() => change({ sorted: open ? undefined : '1' })}
          >
            <Icon name={open ? 'down' : 'next'} />
            Sorted <span>{count}</span>
          </button>
        </h2>
      )}
      {count > 0 && open && <List workspace={workspace} onUndone={undone} />}
    </section>
  );
}
