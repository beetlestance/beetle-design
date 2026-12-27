/* What is answered to a comment: a reply, while it is not resolved, and on a fixed one Resolve or
   Reopen, which asks what is still wrong. Used by the comments of a design and of screenshots. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';

type Box = 'reply' | 'reopen';

/** Which box is open on a comment, and the buttons focus goes back to. */
export function useAnswering() {
  const [open, setOpen] = useState<Box>();
  const reply = useRef<HTMLButtonElement>(null);
  const reopen = useRef<HTMLButtonElement>(null);
  const back = useRef<RefObject<HTMLButtonElement | null>>(undefined);
  useEffect(() => {
    if (open) return;
    back.current?.current?.focus();
    back.current = undefined;
  }, [open]);
  const close = (to: RefObject<HTMLButtonElement | null>) => {
    back.current = to;
    setOpen(undefined);
  };
  return { open, setOpen, close, reply, reopen };
}

export type Answering = ReturnType<typeof useAnswering>;

export function ReplyButton({ answering, n }: { answering: Answering; n: number | undefined }) {
  const { open, setOpen, close, reply } = answering;
  const pressed = open === 'reply';
  return (
    <button
      ref={reply}
      type="button"
      className="icon-btn cm-reply"
      aria-label={n === undefined ? 'Reply to comment' : `Reply to comment ${n}`}
      aria-expanded={pressed}
      {...tip('Reply')}
      onClick={() => (pressed ? close(reply) : setOpen('reply'))}
    >
      <Icon name="reply" />
    </button>
  );
}

function AnswerBox(props: {
  label: string;
  send: string;
  /** Whether it may be sent empty. */
  optional?: boolean;
  saving: boolean;
  /** Calls `done` once saved; until then the words stay in the box. */
  onSend: (text: string, done: () => void) => void;
  onSent: () => void;
  onCancel: () => void;
}) {
  const { label, send, optional = false, saving, onSend, onSent, onCancel } = props;
  const [text, setText] = useState('');
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  const trimmed = text.trim();
  const off = saving || (!optional && !trimmed);
  const submit = () => {
    if (!off) onSend(trimmed, onSent);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <div className="cm-answer">
      <label htmlFor={id}>{label}</label>
      <textarea
        ref={field}
        id={id}
        value={text}
        maxLength={4000}
        rows={3}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKey}
      />
      <div className="cm-acts">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn ghost cm-resolve" disabled={off} onClick={submit}>
          {send}
        </button>
      </div>
    </div>
  );
}

export function CommentAnswers(props: {
  status: 'open' | 'fixed' | 'resolved' | 'reopened';
  answering: Answering;
  saving: boolean;
  onResolve: () => void;
  /** `text` is what is still wrong, empty when not said. */
  onReopen: (text: string, done: () => void) => void;
  onReply: (text: string, done: () => void) => void;
}) {
  const { status, answering, saving, onResolve, onReopen, onReply } = props;
  const { open, setOpen, close, reply, reopen } = answering;
  if (status === 'resolved') return null;
  const reopening = open === 'reopen' && status === 'fixed';
  return (
    <>
      {open === 'reply' && (
        <AnswerBox
          label="Reply"
          send="Reply"
          saving={saving}
          onSend={onReply}
          onSent={() => close(reply)}
          onCancel={() => close(reply)}
        />
      )}
      {reopening && (
        <AnswerBox
          label="What is still wrong?"
          send="Reopen"
          optional
          saving={saving}
          onSend={onReopen}
          // Reopened, its Reopen button is gone.
          onSent={() => close(reply)}
          onCancel={() => close(reopen)}
        />
      )}
      {status === 'fixed' && !reopening && (
        <div className="cm-acts">
          <button type="button" className="btn ghost cm-resolve" disabled={saving} onClick={onResolve}>
            Resolve
          </button>
          <button ref={reopen} type="button" className="btn ghost" disabled={saving} onClick={() => setOpen('reopen')}>
            Reopen
          </button>
        </div>
      )}
    </>
  );
}
