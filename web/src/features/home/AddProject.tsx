import { useEffect, useId, useRef, useState } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Dialog } from '../../components/Dialog.js';
import { Ways } from './FirstRun.js';
import type { Project } from './SampleWay.js';
import type { BundleUpload } from './upload/useBundleUpload.js';

/** "Add project": a dialog over Home with the same three ways as the first run. Escape or ×
    closes it and puts focus back on the button; an upload carries on and stays under Uploads.
    Playwright output picked here replaces it with the import dialog, in the same render, so only
    one dialog holds the page inert at a time. */
export function AddProject({ sample, upload }: { sample: Project | undefined; upload: BundleUpload }) {
  const [wanted, setOpen] = useState(false);
  const importing = upload.dialog.state !== null;
  const open = wanted && !importing;
  useEffect(() => {
    if (importing) setOpen(false);
  }, [importing]);
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn add-project"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Add project
      </button>
      {open && (
        <Dialog
          wide
          labelledBy={titleId}
          canClose
          onClose={() => setOpen(false)}
          initialFocus={close}
          returnFocus={() => button.current}
        >
          <div className="sheet-head">
            <h2 id={titleId}>Add project</h2>
            <button
              ref={close}
              type="button"
              className="icon-btn sheet-close"
              aria-label="Close"
              {...tip('Close (Escape)')}
              onClick={() => setOpen(false)}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <Ways sample={sample} upload={upload} heading="h3" />
        </Dialog>
      )}
    </>
  );
}
