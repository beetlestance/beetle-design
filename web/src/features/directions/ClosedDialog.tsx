/* The variants no longer open: each can be shown, and an Admin removes it for good. */
import { useId, useRef, useState } from 'react';
import type { People } from '../../app/people.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { Dialog } from '../../components/Dialog.js';
import { DialogList } from '../../components/DialogList.js';
import { useDirectionWrites, type Direction } from './data.js';
import { closedWhen } from './model.js';

interface Props {
  project: string;
  closed: Direction[];
  people: People | undefined;
  admin: boolean;
  onShow: (direction: Direction) => void;
  onClose: () => void;
}

function Remove({ project, direction, onDone }: { project: string; direction: Direction; onDone: () => void }) {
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
      returnFocus={() => document.querySelector<HTMLElement>('.vr-closed-list button, .vr-closedbtn')}
    >
      <p>Its changes and comments are deleted for good. The design is not changed.</p>
    </ConfirmDialog>
  );
}

export function ClosedDialog({ project, closed, people, admin, onShow, onClose }: Props) {
  const title = useId();
  const done = useRef<HTMLButtonElement>(null);
  const [removing, setRemoving] = useState<Direction>();
  // One dialog at a time: the question takes the list's place.
  if (removing) return <Remove project={project} direction={removing} onDone={() => setRemoving(undefined)} />;
  return (
    <Dialog
      labelledBy={title}
      className="dr-dialog"
      canClose
      onClose={onClose}
      initialFocus={done}
      returnFocus={() => document.querySelector<HTMLElement>('.vr-closedbtn')}
    >
      <h2 id={title}>Closed variants</h2>
      <div className="dialog-body">
        <DialogList className="vr-closed-list" label="Closed variants">
          {closed.map((direction) => (
            <li key={direction.id}>
              <b>{direction.name}</b>
              <span>{direction.sentence}</span>
              <span className="quiet">{closedWhen(direction, people)}</span>
              <div>
                <button
                  type="button"
                  className="btn ghost"
                  aria-label={`Show ${direction.name}`}
                  onClick={() => onShow(direction)}
                >
                  Show
                </button>
                {admin && (
                  <button
                    type="button"
                    className="btn ghost"
                    aria-label={`Remove ${direction.name}`}
                    onClick={() => setRemoving(direction)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </DialogList>
        <p className="quiet">Kept until someone removes them.</p>
      </div>
      <div className="dialog-foot">
        <button ref={done} type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
