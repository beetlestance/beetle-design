import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { come, useComeAndGo } from './motion.js';

const focusable = 'button, [href], input, select, textarea, summary, [contenteditable="true"], [tabindex]';

function tabStops(box: HTMLElement) {
  return [...box.querySelectorAll<HTMLElement>(focusable)].filter(
    (item) =>
      item.tabIndex >= 0 &&
      !item.matches(':disabled') &&
      !item.closest('[inert], [hidden]') &&
      item.getClientRects().length > 0 &&
      getComputedStyle(item).visibility === 'visible',
  );
}

/** Keeps Tab and Shift+Tab inside the dialog. */
function trapTab(event: KeyboardEvent<HTMLDivElement>) {
  const items = tabStops(event.currentTarget);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    event.preventDefault();
    event.currentTarget.focus();
    return;
  }
  if (!items.some((item) => item === document.activeElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** On close, focus goes where `target` says: the element that opened the dialog, or another if that
    is gone. Asked in the next task, once the page has rendered what closing the dialog changed. */
function useReturnFocus(target: () => HTMLElement | null) {
  const latest = useRef(target);
  latest.current = target;
  useEffect(
    () => () => {
      setTimeout(() => {
        const element = latest.current();
        if (element && !element.hasAttribute('tabindex') && !element.matches(focusable)) element.tabIndex = -1;
        element?.focus();
      }, 0);
    },
    [],
  );
}

/** The dialog's own layer at the end of the body; everything else on the page is inert while it is open. */
function useLayer(): HTMLDivElement | undefined {
  const [layer, setLayer] = useState<HTMLDivElement>();
  useEffect(() => {
    const element = document.createElement('div');
    document.body.append(element);
    const others = [...document.body.children].filter((child) => child !== element && !child.hasAttribute('inert'));
    for (const other of others) other.setAttribute('inert', '');
    setLayer(element);
    return () => {
      for (const other of others) other.removeAttribute('inert');
      element.remove();
    };
  }, []);
  return layer;
}

export interface DialogProps {
  labelledBy: string;
  describedBy?: string | undefined;
  /** `wide` is a wide sheet (Add project); the default is a small centred card. */
  wide?: boolean;
  /** One more class on the dialog, for a dialog with its own layout. */
  className?: string;
  /** Whether Escape closes the dialog now (not while its action runs). */
  canClose: boolean;
  onClose: () => void;
  /** Where focus starts. */
  initialFocus: RefObject<HTMLElement | null>;
  /** Where focus goes on close: the element that opened the dialog while it is still there. */
  returnFocus: () => HTMLElement | null;
  children: ReactNode;
}

/** A modal dialog: focus moves in and stays inside, Escape closes it, the rest of the page is inert,
    and closing returns focus to the element that opened it. */
export function Dialog(props: DialogProps) {
  const scrim = useRef<HTMLDivElement>(null);
  const layer = useLayer();
  const box = useRef<HTMLDivElement>(null);
  useComeAndGo(scrim, 'scrim', layer);
  useLayoutEffect(() => (box.current ? come(box.current, 'dialog') : undefined), [layer]);
  useReturnFocus(props.returnFocus);
  const { initialFocus } = props;
  useEffect(() => {
    if (!layer || !box.current) return;
    initialFocus.current?.focus();
    if (!box.current.contains(document.activeElement)) (tabStops(box.current)[0] ?? box.current).focus();
  }, [layer, initialFocus]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // A dialog opened over this one sends its keys up here through React, though it is not inside.
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === 'Tab') trapTab(event);
    if (event.key === 'Escape' && props.canClose) {
      event.preventDefault();
      props.onClose();
    }
  };
  if (!layer) return null;
  return createPortal(
    <div ref={scrim} className={`dialog-scrim${props.wide ? ' is-sheet' : ''}`}>
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape and Tab are handled for the whole dialog */}
      <div
        ref={box}
        className={`dialog${props.wide ? ' is-wide' : ''}${props.className ? ` ${props.className}` : ''}`}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={props.labelledBy}
        aria-describedby={props.describedBy}
        onKeyDown={onKeyDown}
      >
        {props.children}
      </div>
    </div>,
    layer,
  );
}
