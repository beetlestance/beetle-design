/* Where the clipboard refused Copy link: the link in a read-only field, selected, to copy by hand. */
import { useEffect, useRef } from 'react';
import { tip } from './HoverLabel.js';
import { StatusDot } from './StatusDot.js';

export function LinkField({ label, link, onClose }: { label: string; link: string; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [link]);
  return (
    <div className="saved-ok saved-link">
      <StatusDot tone="warn" />
      <label>
        <span>{label}</span>
        <input
          ref={field}
          readOnly
          value={link}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            onClose();
          }}
        />
      </label>
      <button type="button" className="icon-btn" aria-label="Dismiss" {...tip('Dismiss (Escape)')} onClick={onClose}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
