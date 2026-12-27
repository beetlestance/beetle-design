/* Checks' Sorted fold: every break a person answered for, by whom, and Undo. */
import { onAScreen } from '@beetle-design/contracts';
import type { DesignComment, DesignSorted } from '@beetle-design/contracts';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useReadOnly } from '../../../app/account.js';
import { personOf } from '../../../app/people.js';
import { FoldHead } from '../../checks/LineFold.js';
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
  const mine = comments.filter((c) => c.screen === entry.screen && onAScreen(c));
  const comment = mine.find((c) => c.id === entry.comment);
  if (!comment) return null;
  const to = carried(params, { panel: 'comments', comment: comment.id, state: comment.state });
  return (
    <>
      {' · '}
      <Link to={screenPath(workspace.project, entry.screen) + to}>Comment {mine.indexOf(comment) + 1}</Link>,{' '}
      {comment.status}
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
  const ended = endedBy(entry, (field) => schemaOf(design, screen, field), comments);
  const fields = [entry.field, ...(entry.also ?? []).map((a) => a.field)];
  const name = `${screen?.title ?? entry.screen} ${fields.join(', ')}`;
  return (
    <li>
      <span>
        <b>{entry.says}</b>
        <span>
          {name} · {ANSWERS[entry.choice]} · {by} · {when.format(new Date(entry.at))}
          <BugComment workspace={workspace} entry={entry} comments={comments} />
        </span>
        {entry.limit && <small>{`${entry.limit.name} ${entry.limit.value} would rule it out.`}</small>}
        {entry.browser && <small>{entry.browser}</small>}
        {ended && <small>{ended}</small>}
      </span>
      {undo && (
        <button type="button" className="btn ghost" onClick={undo}>
          Undo<span className="sr-only">: {name}</span>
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
      <p className="ck-note">
        Left out of the findings. One is listed again when a smaller value breaks the page, when its field’s schema
        changes, or when a bug’s comment is resolved and it still breaks.
      </p>
      {unsort.error && (
        <p className="ck-note" role="alert">
          {unsort.error.message}
        </p>
      )}
      <ul className="ck-gaplines">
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
  if (error && !data)
    return (
      <p className="ck-note" role="alert">
        What was sorted could not be read. {error.message}
      </p>
    );
  const count = data?.sorted.length ?? 0;
  const open = params.get('sorted') === '1';
  // The pressed Undo is gone with its row, and with the last one the list: the focus stays here.
  const undone = (field: string) => {
    setSaid(`${field} is listed again.`);
    box.current?.focus();
  };
  return (
    <section ref={box} className="ck-gap" aria-label="Sorted" tabIndex={-1}>
      <p className="sr-only" role="status">
        {said}
      </p>
      {count > 0 && (
        <>
          <FoldHead label={`Sorted ${count}`} open={open} onToggle={() => change({ sorted: open ? undefined : '1' })} />
          {open && <List workspace={workspace} onUndone={undone} />}
        </>
      )}
    </section>
  );
}
