/* Hand off a named version (D6): which screens are approved there, what is still open, and the .zip or
   the words for an agent. Nothing is stored or sent; closing it leaves the review as it was. */
import { onAScreen } from '@beetle-design/contracts';
import { useId, useRef, useState } from 'react';
import { DialogList } from '../../../components/DialogList.js';
import { copyText } from '../../../app/files.js';
import { Dialog } from '../../../components/Dialog.js';
import { tip } from '../../../components/HoverLabel.js';
import { useDownload, useHandoff, type Handoff, type HandoffScreen } from './data.js';
import { notesLine, openOn, plural, promptOf, someOf, STATUS } from './words.js';

export interface HandoffDialogProps {
  project: { id: string; name: string };
  version: { id: string; name: string };
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}

/** The answer, whether the rest is included, and which screens that makes. */
function useChoice(project: string, version: string) {
  const query = useHandoff(project, version);
  const [included, setIncluded] = useState(false);
  const screens = query.data?.screens ?? [];
  const approved = screens.filter((s) => s.status === 'approved');
  const rest = screens.length - approved.length;
  // With everything approved there is nothing more to include.
  const all = included && rest > 0;
  // A design with no screens hands off its tokens, components and assets: nothing waits for approval.
  const bare = query.data !== undefined && screens.length === 0 && query.data.leftOut.length === 0;
  return { query, screens, chosen: all ? screens : approved, rest, all, setIncluded, bare };
}

type Choice = ReturnType<typeof useChoice>;

function Screen(props: { screen: HandoffScreen; version: string; out: boolean; open: number }) {
  const { screen, version, out, open } = props;
  const { tone, badge, why } = STATUS[screen.status];
  return (
    <li className={out ? 'is-out' : undefined}>
      <b>{screen.title}</b>
      <span className={`dz-badge ${tone}`}>{badge}</span>
      {/* Which files changed is a hover away: the line stays short. */}
      <small title={screen.changed && someOf(screen.changed)}>{why(screen, version, open)}</small>
    </li>
  );
}

function Screens({ choice, version, onChange }: { choice: Choice; version: string; onChange: () => void }) {
  const { query, screens, chosen, rest, all, setIncluded } = choice;
  const unresolved = (query.data?.comments ?? []).filter((c) => c.status === 'open' || c.status === 'reopened');
  const openOf = (screen: string) => unresolved.filter((c) => c.screen === screen && onAScreen(c)).length;
  return (
    <section>
      <h3>
        Screens <span className="ho-count">{screens.length}</span>
      </h3>
      <DialogList className="ho-list" label="Screens">
        {screens.map((s) => (
          <Screen key={s.id} screen={s} version={version} out={!chosen.includes(s)} open={openOf(s.id)} />
        ))}
      </DialogList>
      {rest > 0 && (
        <label className="ho-check">
          <input
            type="checkbox"
            checked={all}
            onChange={(event) => {
              setIncluded(event.target.checked);
              onChange();
            }}
          />
          <span>
            Include the {rest === 1 ? 'screen' : `${rest} screens`} not approved at {version}
            <small>Marked as not approved everywhere in the handoff.</small>
          </span>
        </label>
      )}
    </section>
  );
}

function StillOpen({ handoff, screens }: { handoff: Handoff; screens: readonly HandoffScreen[] }) {
  const lines = openOn(handoff, screens);
  if (lines.length === 0) return null;
  return (
    <section>
      <h3>Still open</h3>
      <ul className="ho-lines">
        {lines.map(({ tone, text }) => (
          <li key={text} className={tone || undefined}>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Notes({ handoff, screens }: { handoff: Handoff; screens: readonly HandoffScreen[] }) {
  const line = notesLine(handoff, screens);
  if (line === '') return null;
  return (
    <section>
      <h3>Notes for the builder</h3>
      <p className="ho-p">{line}</p>
    </section>
  );
}

function Agent({ prompt }: { prompt: string | undefined }) {
  const [copied, setCopied] = useState<{ prompt: string; ok: boolean }>();
  const now = copied?.prompt === prompt ? copied : undefined;
  return (
    <section>
      <h3>Or tell an agent</h3>
      {prompt === undefined ? (
        <p className="ho-p">Nothing to hand off yet.</p>
      ) : (
        <div className="ho-agent">
          <p>{prompt}</p>
          <button
            type="button"
            className="btn ghost"
            onClick={() => void copyText(prompt).then((ok) => setCopied({ prompt, ok }))}
          >
            {now?.ok ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      <p role="status" className={now?.ok === false ? 'ho-p' : 'sr-only'}>
        {now && (now.ok ? 'Copied.' : 'The browser did not allow copying. Select the text and copy it.')}
      </p>
    </section>
  );
}

function Body({ choice, version, onChange }: { choice: Choice; version: string; onChange: () => void }) {
  const { query, chosen, all, bare } = choice;
  const handoff = query.data;
  if (query.isError)
    return (
      <div role="alert" className="ho-body">
        <p className="ho-p">The handoff could not be read. {query.error.message}</p>
      </div>
    );
  if (!handoff)
    return (
      <div className="ho-body">
        <p className="ho-p" role="status">
          Reading the approvals
        </p>
      </div>
    );
  return (
    <div className="ho-body">
      {!bare && <Screens choice={choice} version={version} onChange={onChange} />}
      <StillOpen handoff={handoff} screens={chosen} />
      <section>
        <h3>In the .zip</h3>
        <p className="ho-p">
          {bare
            ? 'A README, tokens, components, styles and assets. The design has no screens yet.'
            : 'A README, every screen live in one page (no sign-in), data, tokens, schema, states, fixtures and markup.'}
        </p>
      </section>
      <Notes handoff={handoff} screens={chosen} />
      <Agent prompt={chosen.length > 0 || bare ? promptOf(handoff, all) : undefined} />
    </div>
  );
}

function footLine(choice: Choice, download: ReturnType<typeof useDownload>, version: string): string {
  const { query, screens, chosen, all, bare } = choice;
  if (!query.data) return '';
  if (download.isError) return `Not downloaded. ${download.error.message}`;
  if (download.isPending) return 'Making the .zip';
  if (download.isSuccess) return `Downloaded ${download.data}.`;
  if (bare) return 'Tokens, components and assets.';
  if (chosen.length === 0) return `No screen is approved at ${version}. Approve one, or include them.`;
  const of = `${chosen.length} of ${plural(screens.length, 'screen')}`;
  return all ? `${of}, approved or not.` : `${of} ${chosen.length === 1 ? 'is' : 'are'} approved at ${version}.`;
}

/** The foot's one button: the download, or reading the handoff again where that failed. */
function FootButton(props: { choice: Choice; download: ReturnType<typeof useDownload>; describedBy: string }) {
  const { choice, download, describedBy } = props;
  const { query } = choice;
  const failed = query.isError;
  const nothing = choice.chosen.length === 0 && !choice.bare;
  const blocked = failed ? query.isFetching : nothing || download.isPending;
  const act = () => (failed ? void query.refetch() : download.mutate(choice.all));
  return (
    <button
      type="button"
      className="btn is-main"
      aria-disabled={blocked}
      aria-describedby={describedBy}
      onClick={() => !blocked && act()}
    >
      {failed ? 'Try again' : 'Download .zip'}
    </button>
  );
}

export function HandoffDialog({ project, version, onClose, returnFocus }: HandoffDialogProps) {
  const titleId = useId();
  const footId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const choice = useChoice(project.id, version.id);
  const download = useDownload(project.id, version.id);
  return (
    <Dialog
      labelledBy={titleId}
      className="ho"
      canClose
      onClose={onClose}
      initialFocus={close}
      returnFocus={returnFocus}
    >
      <div className="ex-top">
        <div className="ho-title">
          <h2 id={titleId}>Hand off {version.name}</h2>
          <p className="ex-sub">{project.name} · for whoever builds it</p>
        </div>
        <button
          ref={close}
          type="button"
          className="icon-btn panel-x"
          aria-label="Close"
          onClick={onClose}
          {...tip('Close (Escape)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <Body choice={choice} version={version.name} onChange={() => download.reset()} />
      <div className="ex-foot">
        <span className="ex-dim" role="status" id={footId}>
          {footLine(choice, download, version.name)}
        </span>
        <FootButton choice={choice} download={download} describedBy={footId} />
      </div>
    </Dialog>
  );
}
