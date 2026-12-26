/* The directions no longer open: each can be reviewed, and an Admin removes it for good. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { People } from '../../app/people.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { usePanelFocus } from './usePanelFocus.js';
import { useDirectionWrites, type Direction } from './data.js';
import { closedWhen } from './model.js';
import { Message } from '../../components/Message.js';

interface Props {
  project: string;
  closed: Direction[];
  people: People | undefined;
  admin: boolean;
  review: (direction: Direction) => string;
  onClose: () => void;
}

function Remove(props: { project: string; direction: Direction; from: Element | null; onDone: () => void }) {
  const { project, direction, from, onDone } = props;
  const { remove } = useDirectionWrites(project);
  return (
    <ConfirmDialog
      title={`Remove “${direction.name}”?`}
      confirm="Remove"
      busyLabel="Removing…"
      busy={remove.isPending}
      problem={remove.error?.message}
      onCancel={onDone}
      onConfirm={() => remove.mutate(direction.id, { onSuccess: onDone })}
      returnFocus={() =>
        from instanceof HTMLElement && from.isConnected ? from : document.querySelector<HTMLElement>('.dr-closed a')
      }
    >
      <p>Its changes and comments are deleted for good. The design is not changed.</p>
    </ConfirmDialog>
  );
}

export function ClosedPanel({ project, closed, people, admin, review, onClose }: Props) {
  const panel = usePanelFocus(true, onClose);
  const [removing, setRemoving] = useState<{ direction: Direction; from: Element }>();
  return (
    <section ref={panel} className="rv-comments dr-closed" aria-label="Closed directions">
      <div className="thread-head">
        <h2>Closed directions</h2>
        <button type="button" className="icon-btn panel-x" aria-label="Hide closed directions" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {closed.length === 0 && (
        <Message small>
          <p>None.</p>
        </Message>
      )}
      <ul>
        {closed.map((direction) => (
          <li key={direction.id}>
            <b>{direction.name}</b>
            <span>{direction.sentence}</span>
            <span className="quiet">{closedWhen(direction, people)}</span>
            <div>
              <Link className="btn ghost" to={review(direction)} aria-label={`Review ${direction.name}`}>
                Review
              </Link>
              {admin && (
                <button
                  type="button"
                  className="btn ghost dr-plain"
                  aria-label={`Remove ${direction.name}`}
                  onClick={(event) => setRemoving({ direction, from: event.currentTarget })}
                >
                  Remove
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="quiet dr-kept">Kept until someone removes them.</p>
      {removing && <Remove project={project} {...removing} onDone={() => setRemoving(undefined)} />}
    </section>
  );
}
