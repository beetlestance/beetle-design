import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

export type Pin = { x: number; y: number };

/** Focuses the returned element on open and gives focus back to where it was on close. */
export function useFocusWhileOpen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => {
      if (before?.isConnected) before.focus();
    };
  }, []);
  return ref;
}

/** The comment popover (viewer plan): opened by `c`, `r`, New comment or a click on the
    screenshot, which pins it there. Focus goes to the text and returns where it was on close. */
export function Composer(props: {
  pin: Pin | undefined;
  primary: 'comment' | 'changes';
  saving: boolean;
  onClearPin: () => void;
  onSend: (text: string, requestChanges: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const { pin, primary, saving, onClearPin, onSend, onClose } = props;
  const [text, setText] = useState('');
  const field = useFocusWhileOpen<HTMLTextAreaElement>();
  const trimmed = text.trim();
  const send = async (requestChanges: boolean) => {
    if (!trimmed || saving) return;
    if (await onSend(trimmed, requestChanges)) onClose();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void send(primary === 'changes');
    }
  };
  const button = (changes: boolean) => (
    <button
      type={(primary === 'changes') === changes ? 'submit' : 'button'}
      className={(primary === 'changes') === changes ? 'btn' : 'btn ghost'}
      disabled={!trimmed || saving}
      onClick={(primary === 'changes') === changes ? undefined : () => void send(changes)}
    >
      {changes ? 'Comment and request changes' : 'Comment'}
    </button>
  );
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape and Ctrl+Enter inside the form
    <form
      className={`rv-composer ${pin ? 'at-pin' : ''}`}
      aria-label="New comment"
      onKeyDown={onKey}
      onSubmit={(event) => {
        event.preventDefault();
        void send(primary === 'changes');
      }}
    >
      <div className="composer-head">
        <label htmlFor="comment-text">{pin ? `Comment pinned at ${pin.x}, ${pin.y}` : 'Comment on this shot'}</label>
        {pin ? (
          <button type="button" className="btn ghost" onClick={onClearPin}>
            Remove pin
          </button>
        ) : (
          <span className="quiet">Click the screenshot to pin</span>
        )}
      </div>
      <textarea
        id="comment-text"
        ref={field}
        value={text}
        maxLength={4000}
        rows={4}
        placeholder="What should change? An agent gets this as a task."
        onChange={(event) => setText(event.target.value)}
      />
      <p className="composer-hint quiet">
        <kbd>Ctrl</kbd> <kbd>Enter</kbd> sends, <kbd>Esc</kbd> closes
      </p>
      <div className="composer-foot">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        {button(false)}
        {button(true)}
      </div>
    </form>
  );
}
