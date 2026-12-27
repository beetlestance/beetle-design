/* What is done with a comment while it is open: its author edits, deletes and resolves it, and an
   Admin resolves anyone's. Used by the comments of a design and of screenshots. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ConfirmDialog } from './ConfirmDialog.js';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';

export function OwnActions(props: {
  /** Whether the reader wrote it; an Admin who did not only resolves it. */
  own: boolean;
  saving: boolean;
  deleting: boolean;
  problem?: string | undefined;
  onEdit: () => void;
  /** Calls `done` once the dialog has nothing more to say. */
  onDelete: (done: () => void) => void;
  onResolve: () => void;
  /** Where focus goes once the comment is gone. */
  fallback: string;
}) {
  const { own, saving, deleting, problem, onEdit, onDelete, onResolve, fallback } = props;
  const [asking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <span className="cm-own">
      {own && (
        <>
          <button type="button" className="icon-btn" aria-label="Edit comment" {...tip('Edit')} onClick={onEdit}>
            <Icon name="edit" />
          </button>
          <button
            ref={opener}
            type="button"
            className="icon-btn"
            aria-label="Delete comment"
            {...tip('Delete')}
            onClick={() => setAsking(true)}
          >
            <Icon name="trash" />
          </button>
        </>
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label="Resolve comment"
        {...tip('Resolve')}
        disabled={saving}
        onClick={onResolve}
      >
        <Icon name="approve" />
      </button>
      {asking && (
        <ConfirmDialog
          title="Delete this comment?"
          confirm="Delete"
          busyLabel="Deleting…"
          busy={deleting}
          problem={problem}
          onConfirm={() => onDelete(() => setAsking(false))}
          onCancel={() => setAsking(false)}
          returnFocus={() => opener.current ?? document.querySelector<HTMLElement>(fallback)}
        >
          <p>It cannot be brought back.</p>
        </ConfirmDialog>
      )}
    </span>
  );
}

/** The words of a comment or of a reply, being changed by their author. */
export function CommentEdit(props: {
  /** The box's accessible name. */
  label?: string;
  text: string;
  saving: boolean;
  /** Calls `done` once saved. */
  onSave: (text: string, done: () => void) => void;
  onDone: () => void;
}) {
  const { label = 'Comment text', saving, onSave, onDone } = props;
  const [text, setText] = useState(props.text);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  const trimmed = text.trim();
  const save = () => {
    if (!trimmed || saving) return;
    if (trimmed === props.text) return onDone();
    onSave(trimmed, onDone);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onDone();
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  };
  return (
    <div className="cm-edit">
      <textarea
        ref={field}
        aria-label={label}
        value={text}
        maxLength={4000}
        rows={3}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKey}
      />
      <div className="cm-acts">
        <button type="button" className="btn ghost" onClick={onDone}>
          Cancel
        </button>
        <button type="button" className="btn" disabled={!trimmed || saving} onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}
