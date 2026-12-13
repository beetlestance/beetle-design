import { useEffect, useId, useRef, useState } from 'react';
import { PushWays } from './PushWays.js';

/** "Add project": push is the only way in today, so the panel explains it. Escape or Close
    hides it and puts focus back on the button. */
export function AddProject() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  useEffect(() => {
    if (!open) return undefined;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn add-project"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        Add project
      </button>
      {open && (
        <section ref={panel} id={panelId} className="add-panel" aria-label="Add project" tabIndex={-1}>
          <div className="add-head">
            <p className="lead">Each bundle you push becomes a project, or a new revision of one.</p>
            <button type="button" className="btn ghost" onClick={close}>
              Close
            </button>
          </div>
          <PushWays />
        </section>
      )}
    </>
  );
}
