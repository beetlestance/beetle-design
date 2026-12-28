import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { useComeAndGo } from '../../components/motion.js';
import { useBesideChosen } from './useBesideChosen.js';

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

/** An unsent text held outside its box, for a comment that moves to another one. */
export type Unsent = { current: string };

export function useUnsent(kept: Unsent | undefined) {
  const [text, setText] = useState(() => kept?.current ?? '');
  useEffect(() => {
    if (kept) kept.current = text;
  }, [kept, text]);
  return [text, setText] as const;
}

interface PinProps {
  pin: Pin | undefined;
  /** A point is being placed from the keyboard. */
  placing: boolean;
  /** A screenshot on screen takes pins (Beside or Alone), so Place pin is offered. */
  canPlace: boolean;
  onPlace: () => void;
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

/** How to pin the comment; nothing once it is pinned, as the pin shows on the screenshot. */
function PinLine({ pin, placing, canPlace, onPlace, button }: PinProps & { button: Ref<HTMLButtonElement> }) {
  if (placing) return <p className="composer-at">Placing a pin…</p>;
  if (pin) return null;
  if (!canPlace) return <p className="composer-at">Pins go on Beside or Alone</p>;
  return (
    <p className="composer-at">
      <span>Click the screenshot, or</span>
      <button ref={button} type="button" className="btn ghost" onClick={onPlace}>
        Place pin
      </button>
    </p>
  );
}

/** The comment popover (viewer plan): opened by `c`, New comment or a click on the
    screenshot, which pins it there; Place pin pins it from the keyboard. Focus goes to the text
    and returns where it was on close. */
export function Composer(
  props: PinProps & {
    saving: boolean;
    onSend: (text: string) => Promise<boolean>;
    onClose: () => void;
    kept?: Unsent | undefined;
  },
) {
  const { saving, onSend, onClose } = props;
  const [text, setText] = useUnsent(props.kept);
  const { field, button: placeButton } = useFocusAfterPlacing(props.placing, props.pin !== undefined);
  const trimmed = text.trim();
  const form = useRef<HTMLFormElement>(null);
  useComeAndGo(form, 'card');
  const style = useBesideChosen(form, props.pin !== undefined || props.placing);
  const send = async () => {
    if (!trimmed || saving) return;
    if (await onSend(trimmed)) onClose();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void send();
    }
  };
  // Out of the stage's layer, or the side panels would be drawn over it.
  return createPortal(
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape and Ctrl+Enter inside the form
    <form
      ref={form}
      style={style}
      className={`rv-composer ${props.pin ? 'at-pin' : ''}`}
      aria-label="New comment"
      onKeyDown={onKey}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <h2>Comment on this shot</h2>
      <PinLine {...props} button={placeButton} />
      <label htmlFor="comment-text">What should change? An agent gets this as a task.</label>
      <textarea
        id="comment-text"
        ref={field}
        value={text}
        maxLength={4000}
        rows={3}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="composer-foot">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn" disabled={!trimmed || saving}>
          Comment
        </button>
      </div>
    </form>,
    document.body,
  );
}
