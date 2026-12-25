/* Add project: its button, and a dialog with the three ways side by side. */
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useProgramOrigin } from '../../app/account.js';
import { Dialog } from '../../components/Dialog.js';
import { tip } from '../../components/HoverLabel.js';
import { CopyBox } from './CopyBox.js';
import { UploadWay } from './UploadWay.js';
import type { BundleUpload } from './upload/useBundleUpload.js';

export function AddProjectButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn add-project" aria-haspopup="dialog" onClick={onClick}>
      Add project
    </button>
  );
}

function AgentWay() {
  const origin = useProgramOrigin(window.location.origin);
  const url = `${origin}/mcp`;
  return (
    <div className="way">
      <h3>With your agent</h3>
      <p>Add the server, then ask your agent for a design.</p>
      <CopyBox text={url} what="the MCP address" />
      <CopyBox of="Claude Code" text={`claude mcp add --transport http beetle-design ${url}`} what="the command" />
      <p>Then ask, for example:</p>
      <CopyBox text="Design a settings screen for this app." what="the example" />
    </div>
  );
}

function CommandWay() {
  const origin = useProgramOrigin(window.location.origin);
  return (
    <div className="way">
      <h3>Command line</h3>
      <p>Install, sign in and push a .zip or a bundle folder.</p>
      <CopyBox text="brew install beetlestance/tap/beetle-design" what="the install command" />
      <CopyBox text={`beetle-design login ${origin}`} what="the sign-in command" />
      <CopyBox text="beetle-design push screenshots.zip" what="the push command" />
      <p>
        <a href="/docs/start/first-import/">Import a .zip with one request</a> or use the{' '}
        <a href="/docs/reference/api/#upload-protocol">Upload API</a>.
      </p>
      <Link className="btn ghost" to="/installation?tab=tokens">
        Create a token
      </Link>
    </div>
  );
}

interface Props {
  upload: BundleUpload;
  open: boolean;
  onClose: () => void;
}

/** Escape or × closes it and puts focus back on Add project; an upload carries on and stays under
    Uploads. Playwright output picked here replaces it with the import dialog, in the same render, so
    only one dialog holds the page inert at a time. */
export function AddProjectDialog({ upload, open, onClose }: Props) {
  const importing = upload.dialog.state !== null;
  useEffect(() => {
    if (importing && open) onClose();
  }, [importing, open, onClose]);
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  if (!open || importing) return null;
  return (
    <Dialog
      wide
      className="add-dialog"
      labelledBy={titleId}
      canClose
      onClose={onClose}
      initialFocus={close}
      returnFocus={() => document.querySelector<HTMLElement>('.add-project')}
    >
      <div className="sheet-head">
        <h2 id={titleId}>Add project</h2>
        <button
          ref={close}
          type="button"
          className="icon-btn sheet-close"
          aria-label="Close"
          {...tip('Close (Escape)')}
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="ways">
        <AgentWay />
        <CommandWay />
        <UploadWay upload={upload} />
      </div>
    </Dialog>
  );
}
