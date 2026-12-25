/* Comments folded behind one line at the end of a list: those from earlier versions, and the
   resolved ones. */
import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { Icon } from './Icon.js';
import { arrived, revealResolved, toggleResolved, useResolvedOpen } from './resolved.js';

export function Fold(props: {
  label: string;
  open: boolean;
  onToggle: () => void;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  const { label, open, onToggle, ref, children } = props;
  return (
    <>
      <button ref={ref} type="button" className="dz-gone" aria-expanded={open} onClick={onToggle}>
        <span className="st-chev">
          <Icon name="next" />
        </span>
        {label}
      </button>
      {open && children}
    </>
  );
}

/** "N resolved". Focus comes here when the reader resolves a comment and it leaves the list. */
export function ResolvedFold(props: {
  ids: string[];
  /** The selected comment, or the one a link names. */
  selected: string | undefined;
  children: ReactNode;
}) {
  const { ids, selected, children } = props;
  const open = useResolvedOpen();
  const button = useRef<HTMLButtonElement>(null);
  const linked = selected !== undefined && ids.includes(selected) ? selected : undefined;
  useEffect(() => revealResolved(linked), [linked]);
  useEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body;
    if (arrived(ids) && lost) button.current?.focus();
  });
  if (ids.length === 0) return null;
  return (
    <Fold ref={button} label={`${ids.length} resolved`} open={open} onToggle={toggleResolved}>
      {children}
    </Fold>
  );
}
