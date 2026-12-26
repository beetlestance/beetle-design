/* Add project: its button, and a dialog with the three ways side by side. */
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { runsInstallation, useAccount, useProgramOrigin, type Organisation } from '../../app/account.js';
import { Dialog } from '../../components/Dialog.js';
import { tip } from '../../components/HoverLabel.js';
import { Picker } from '../../components/Picker.js';
import { CopyBox } from './CopyBox.js';
import { UploadSent, UploadWay } from './UploadWay.js';
import { busy, type BundleUpload } from './upload/useBundleUpload.js';

export function AddProjectButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn add-project" aria-haspopup="dialog" onClick={onClick}>
      Add project
    </button>
  );
}

const TOOLS = [
  {
    value: 'claude',
    name: 'Claude Code',
    command: (url: string) => `claude mcp add --transport http beetle-design ${url}`,
  },
  { value: 'codex', name: 'Codex', command: (url: string) => `codex mcp add beetle-design --url ${url}` },
] as const;

function AgentWay() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]['value']>('claude');
  const picked = TOOLS.find((found) => found.value === tool) ?? TOOLS[0];
  const origin = useProgramOrigin(window.location.origin);
  const url = `${origin}/mcp`;
  return (
    <div className="way">
      <h3>With your agent</h3>
      <p>Add the server, then ask your agent for a design.</p>
      <CopyBox text={url} what="the MCP address" />
      <CopyBox
        of={<Picker label="Tool" value={tool} options={TOOLS} onPick={setTool} className="copy-tool" />}
        text={picked.command(url)}
        what="the command"
      />
      <p>Then ask, for example:</p>
      <CopyBox text="Design a settings screen for this app." what="the example" />
    </div>
  );
}

/** A push goes into the oldest organisation one may add to, unless it names another. */
function CommandWay({ organisation }: { organisation: string | undefined }) {
  const origin = useProgramOrigin(window.location.origin);
  const session = useAccount().data;
  const usual = session?.organisations.find((found) => found.role === 'admin')?.id;
  const into = organisation && organisation !== usual ? ` --organisation ${organisation}` : '';
  return (
    <div className="way">
      <h3>Command line</h3>
      <p>Install, sign in and push a .zip or a bundle folder.</p>
      <CopyBox text="brew install beetlestance/tap/beetle-design" what="the install command" />
      <CopyBox text={`beetle-design login ${origin}`} what="the sign-in command" />
      <CopyBox text={`beetle-design push screenshots.zip${into}`} what="the push command" />
      <p>
        <a href="/docs/start/first-import/">Import a .zip with one request</a> or use the{' '}
        <a href="/docs/reference/api/#upload-protocol">Upload API</a>.
      </p>
      <Link className="btn ghost" to={runsInstallation(session) ? '/installation?tab=tokens' : '/tokens'}>
        Create a token
      </Link>
    </div>
  );
}

interface Props {
  upload: BundleUpload;
  open: boolean;
  onClose: () => void;
  /** Where the new project goes. */
  organisation: Organisation | undefined;
}

/** Once a file is chosen the dialog is about it alone, until what became of it has been closed. */
const sent = ({ state, unseen }: BundleUpload) =>
  busy(state) || (unseen && (state.step === 'published' || state.step === 'failed'));

/** Escape or × closes it and puts focus back on Add project; an upload carries on in the uploads
    panel. Playwright output picked here replaces it with the import dialog, in the same render, so
    only one dialog holds the page inert at a time. */
export function AddProjectDialog({ upload, open, onClose, organisation }: Props) {
  const importing = upload.dialog.state !== null;
  useEffect(() => {
    if (importing && open) onClose();
  }, [importing, open, onClose]);
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  if (!open || importing) return null;
  const one = sent(upload);
  const shut = () => {
    if (!busy(upload.state)) upload.acknowledge();
    onClose();
  };
  return (
    <Dialog
      wide={!one}
      className={one ? 'add-sent' : 'add-dialog'}
      labelledBy={titleId}
      canClose
      onClose={shut}
      initialFocus={close}
      returnFocus={() => document.querySelector<HTMLElement>('.add-project')}
    >
      <div className="sheet-head">
        <div>
          <h2 id={titleId}>Add project</h2>
          {organisation && !one && <p className="add-into">Goes into {organisation.name}.</p>}
        </div>
        <button
          ref={close}
          type="button"
          className="icon-btn sheet-close"
          aria-label="Close"
          {...tip('Close (Escape)')}
          onClick={shut}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {one ? (
        <UploadSent upload={upload} onClose={shut} />
      ) : (
        <div className="ways">
          <AgentWay />
          <CommandWay organisation={organisation?.id} />
          <UploadWay upload={upload} />
        </div>
      )}
    </Dialog>
  );
}
