import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';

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

interface PinProps {
  pin: Pin | undefined;
  /** A point is being placed from the keyboard. */
  placing: boolean;
  /** A screenshot on screen takes pins (Beside or Alone), so Place pin is offered. */
  canPlace: boolean;
  onPlace: () => void;
  onClearPin: () => void;
}

/** Focus after placing a pin from the keyboard: the text once placed, Place pin after Escape. */
function useFocusAfterPlacing(placing: boolean, placed: boolean) {
  const field = useFocusWhileOpen<HTMLTextAreaElement>();
  const button = useRef<HTMLButtonElement>(null);
  const was = useRef(placing);
  useEffect(() => {
    if (was.current && !placing) (placed ? field.current : button.current)?.focus();
    was.current = placing;
  }, [placing, placed, field]);
  return { field, button };
}

/** The comment box's heading: where the comment is pinned, and how to pin it. */
function ComposerHead({
  pin,
  placing,
  canPlace,
  onPlace,
  onClearPin,
  button,
}: PinProps & { button: Ref<HTMLButtonElement> }) {
  if (placing)
    return (
      <div className="composer-head">
        <label htmlFor="comment-text">Placing a pin…</label>
      </div>
    );
  return (
    <div className="composer-head">
      <label htmlFor="comment-text">{pin ? `Comment pinned at ${pin.x}, ${pin.y}` : 'Comment on this shot'}</label>
      {pin && (
        <button type="button" className="btn ghost" onClick={onClearPin}>
          Remove pin
        </button>
      )}
      {!pin && canPlace && (
        <>
          <span className="quiet">Click the screenshot, or</span>
          <button ref={button} type="button" className="btn ghost" onClick={onPlace}>
            Place pin
          </button>
        </>
      )}
      {!pin && !canPlace && <span className="quiet">Pins go on Beside or Alone</span>}
    </div>
  );
}

/** The comment popover (viewer plan): opened by `c`, `r`, New comment or a click on the
    screenshot, which pins it there; Place pin pins it from the keyboard. Focus goes to the text
    and returns where it was on close. */
export function Composer(
  props: PinProps & {
    primary: 'comment' | 'changes';
    saving: boolean;
    onSend: (text: string, requestChanges: boolean) => Promise<boolean>;
    onClose: () => void;
  },
) {
  const { primary, saving, onSend, onClose } = props;
  const [text, setText] = useState('');
  const { field, button: placeButton } = useFocusAfterPlacing(props.placing, props.pin !== undefined);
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
      className={`rv-composer ${props.pin ? 'at-pin' : ''}`}
      aria-label="New comment"
      onKeyDown={onKey}
      onSubmit={(event) => {
        event.preventDefault();
        void send(primary === 'changes');
      }}
    >
      <ComposerHead {...props} button={placeButton} />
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
