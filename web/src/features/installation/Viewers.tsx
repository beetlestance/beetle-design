/* The Installation page's Viewers row (decision 022, stage 2; option A): the owner's allow-list, each
   entry with Remove and an inline confirmation, then a field and Add. Network installations only. */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '../../components/Avatar.js';
import { entryMeta, labelOf, plural, removeNote, useViewerEdits, useViewers, type Entry } from './allow-list.js';

type Edits = ReturnType<typeof useViewerEdits>;

/** Remove asks in place; Cancel or Escape puts focus back on Remove. */
function Confirm({ entry, edits, onCancel }: { entry: Entry; edits: Edits; onCancel: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const label = labelOf(entry);
  return (
    <li className="vw-entry is-confirm">
      <div>
        <b>Remove {label}?</b>
        <div className="dim">{removeNote(entry)}</div>
      </div>
      <div className="vw-acts">
        <button ref={cancel} type="button" className="btn plain" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          aria-label={`Remove ${label} now`}
          aria-disabled={edits.busy}
          onClick={() => !edits.busy && void edits.remove(entry)}
        >
          Remove
        </button>
      </div>
    </li>
  );
}

interface ItemProps {
  entry: Entry;
  /** Focus Remove once drawn: the confirmation was cancelled. */
  refocus: boolean;
  onRemove: () => void;
}

function EntryItem({ entry, refocus, onRemove }: ItemProps) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (refocus) button.current?.focus();
  }, [refocus]);
  const label = labelOf(entry);
  const name = entry.people[0]?.name ?? '?';
  return (
    <li className="vw-entry">
      {entry.kind === 'domain' ? (
        <span className="vw-kind" aria-hidden="true">
          @
        </span>
      ) : (
        <Avatar person={{ name, kind: 'owner' }} size="sm" />
      )}
      <div>
        <b>{label}</b>
        <div className="dim">{entryMeta(entry)}</div>
      </div>
      <button ref={button} type="button" className="btn plain" aria-label={`Remove ${label}`} onClick={onRemove}>
        Remove
      </button>
    </li>
  );
}

function Entries({ entries, edits }: { entries: Entry[]; edits: Edits }) {
  const [confirming, setConfirming] = useState<string>();
  const [refocus, setRefocus] = useState<string>();
  const cancel = () => {
    setRefocus(confirming);
    setConfirming(undefined);
  };
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape cancels the confirmation from either button
    <ul className="vw-list" aria-label="Allowed as Viewers" onKeyDown={(event) => event.key === 'Escape' && cancel()}>
      {entries.map((entry) =>
        confirming === entry.id ? (
          <Confirm key={entry.id} entry={entry} edits={edits} onCancel={cancel} />
        ) : (
          <EntryItem
            key={entry.id}
            entry={entry}
            refocus={refocus === entry.id}
            onRemove={() => {
              setRefocus(undefined);
              setConfirming(entry.id);
            }}
          />
        ),
      )}
    </ul>
  );
}

function AddEntry({ edits }: { edits: Edits }) {
  const [draft, setDraft] = useState('');
  const help = useId();
  const problem = useId();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (edits.busy) return;
    if (await edits.add(draft)) setDraft('');
  };
  return (
    <>
      <form className="vw-add" onSubmit={(event) => void submit(event)}>
        <input
          className="vw-input"
          type="text"
          value={draft}
          placeholder="name@example.com or @example.com"
          aria-label="Email or @domain"
          aria-invalid={edits.error ? true : undefined}
          aria-describedby={edits.error ? `${problem} ${help}` : help}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="btn ghost" aria-disabled={edits.busy}>
          Add
        </button>
      </form>
      {edits.error && (
        <p className="vw-error" id={problem} role="alert">
          <span className="sign-in-dot" aria-hidden="true" />
          {edits.error}
        </p>
      )}
      <p className="set-note" role="status">
        {edits.done}
      </p>
      <p className="dim" id={help}>
        An exact email, or @ and a domain for every verified email at it. <code>@example.com</code> does not include{' '}
        <code>eu.example.com</code>. The provider must report the email as verified.
      </p>
    </>
  );
}

/** Who else may sign in: the entries, each with what it admits, and the field that adds one. */
export function ViewersBody() {
  const list = useViewers(true).data;
  const edits = useViewerEdits();
  if (!list) return null;
  const n = list.entries.length;
  return (
    <>
      <b>{n > 0 ? plural(n, 'entry', 'entries') : 'Nobody else'}</b>
      {' · read only: every project and shared link, no comments or decisions'}
      {n > 0 ? (
        <Entries entries={list.entries} edits={edits} />
      ) : (
        <p className="dim">
          Nobody else can sign in yet. Add an email or a domain to let people open every project and shared link, read
          only.
        </p>
      )}
      <AddEntry edits={edits} />
    </>
  );
}

/** On a local installation only this machine opens Beetle Design. */
export function LocalViewers() {
  return (
    <>
      <b>Network only</b>
      <p className="dim">
        On a local installation only this machine opens Beetle Design, so there is nobody to let in. Viewers sign in
        with the OpenID Connect provider that network access uses.
      </p>
    </>
  );
}
