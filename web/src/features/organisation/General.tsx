/* An organisation's General tab: its name, and deleting it once it holds nothing. */
import { useConfirmedWrite } from '../../app/useConfirmedWrite.js';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { useAccount } from '../../app/account.js';
import { deletePath, sendJson, unconfirmedWrite } from '../../app/api.js';
import { useOrganisationsChanged } from '../../app/organisations.js';
import { counted } from '../home/tally.js';
import { writeProblem } from '../installation/member-data.js';

interface Organisation {
  id: string;
  name: string;
}

const pathOf = ({ id }: Organisation) => `/organisations/${encodeURIComponent(id)}`;

/** Saves the name; `said` for a screen reader, `problem` in the row. */
function useRename(organisation: Organisation) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState({ said: '', problem: '' });
  const changed = useOrganisationsChanged();
  const rename = async (name: string) => {
    if (busy) return;
    setBusy(true);
    setNote({ said: '', problem: '' });
    try {
      await sendJson('PATCH', pathOf(organisation), { name });
      await changed();
      setNote({ said: 'Saved.', problem: '' });
    } catch (error) {
      if (unconfirmedWrite(error)) void changed();
      setNote({
        said: '',
        problem: unconfirmedWrite(error) ? writeProblem(error) : `Not saved: ${writeProblem(error)}`,
      });
    }
    setBusy(false);
  };
  return { rename, busy, ...note };
}

function Name({ organisation }: { organisation: Organisation }) {
  const [name, setName] = useState(organisation.name);
  const { rename, busy, said, problem } = useRename(organisation);
  const save = (event: FormEvent) => {
    event.preventDefault();
    void rename(name.trim());
  };
  return (
    <li className="org-set">
      <label className="ac-label" htmlFor="organisation-name">
        Name
      </label>
      <form className="org-setline" onSubmit={save}>
        <input
          id="organisation-name"
          className="vw-input"
          type="text"
          value={name}
          maxLength={60}
          required
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn" aria-disabled={busy}>
          Save
        </button>
      </form>
      <p className="sr-only" role="status">
        {said}
      </p>
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
    </li>
  );
}

/** Why it cannot be deleted; nothing while it can. */
function whyNot(name: string, projects: number, only: boolean): string | undefined {
  if (projects > 0) {
    const them = projects === 1 ? 'it' : 'them';
    return `${name} has ${counted(projects, 'project')}. Move ${them} to another organisation or remove ${them} first.`;
  }
  return only ? 'This is the only organisation, so it cannot be deleted.' : undefined;
}

interface AskProps {
  organisation: Organisation;
  returnFocus: () => HTMLElement | null;
  onCancel: () => void;
}

function Ask({ organisation, returnFocus, onCancel }: AskProps) {
  const navigate = useNavigate();
  const {
    busy,
    problem,
    submit: confirm,
  } = useConfirmedWrite(
    async () => {
      await deletePath(pathOf(organisation));
      // Leave before the lists are read again: this page has nothing to show once it is gone.
      await navigate('/');
    },
    useOrganisationsChanged(),
    () => undefined,
  );
  return (
    <ConfirmDialog
      title={`Delete ${organisation.name}?`}
      confirm="Delete"
      busyLabel="Deleting"
      busy={busy}
      problem={problem}
      onConfirm={() => void confirm()}
      onCancel={onCancel}
      returnFocus={returnFocus}
    >
      <p>This cannot be undone.</p>
    </ConfirmDialog>
  );
}

interface Deletion {
  projects: number;
  only: boolean;
}

function Delete({ organisation, projects, only }: Deletion & { organisation: Organisation }) {
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const why = whyNot(organisation.name, projects, only);
  const people = useAccount().data?.access === 'network';
  const gone = people ? ' Its people lose their role in it and can still sign in.' : '';
  return (
    <li className="org-set">
      <b>Delete this organisation</b>
      <div className="org-setline">
        <p className="dim" id="organisation-why">
          {why ?? `${organisation.name} has no projects.${gone}`}
        </p>
        <button
          ref={button}
          type="button"
          className="btn ghost"
          aria-disabled={why !== undefined}
          aria-describedby="organisation-why"
          onClick={() => !why && setAsking(true)}
        >
          Delete
        </button>
      </div>
      {asking && (
        <Ask organisation={organisation} returnFocus={() => button.current} onCancel={() => setAsking(false)} />
      )}
    </li>
  );
}

interface Props {
  organisation: Organisation;
  /** Deleting is the installation's alone. */
  deletion: Deletion | undefined;
}

export function General({ organisation, deletion }: Props) {
  return (
    <ul className="hp-list org-settings">
      <Name key={organisation.id} organisation={organisation} />
      {deletion && <Delete organisation={organisation} {...deletion} />}
    </ul>
  );
}
