import { useRef, useState } from 'react';
import { sendJson } from '../../app/api.js';
import { AccessSheet } from '../../components/AccessSheet.js';
import { choices, useAccessChange, type Project } from './member-data.js';

type InviteRole = 'reviewer' | 'viewer';

interface Invite {
  entry: string;
  role: InviteRole;
  /** Chosen projects; every project when left out. */
  projects?: string[];
}

/** Adds the rule, then puts the address to sign in at on the clipboard: no mail is sent. */
async function invite(input: Invite): Promise<string> {
  await sendJson('POST', '/access-rules', input);
  const link = window.location.origin;
  const added = `Added ${input.entry.toLowerCase()}.`;
  try {
    await navigator.clipboard.writeText(link);
    return `${added} The sign-in link is copied; send it to them.`;
  } catch {
    return `${added} Send them this link to sign in: ${link}`;
  }
}

function Roles({ role, onRole }: { role: InviteRole; onRole: (role: InviteRole) => void }) {
  return (
    <fieldset className="ac-field">
      <legend>Role</legend>
      {(['reviewer', 'viewer', 'admin'] as const).map((value) => {
        const choice = choices.find((found) => found.value === value);
        const off = value === 'admin';
        return (
          <label key={value} className={`ac-check${off ? ' is-off' : ''}`}>
            <input
              type="radio"
              name="role"
              checked={role === value}
              disabled={off}
              onChange={() => value !== 'admin' && onRole(value)}
            />
            <span>
              {choice?.name}
              <span className="dim">{off ? 'Only for someone who has signed in' : choice?.help}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

interface ScopeProps {
  projects: readonly Project[];
  /** Null: every project. */
  chosen: ReadonlySet<string> | null;
  onChosen: (chosen: ReadonlySet<string> | null) => void;
}

function Scope({ projects, chosen, onChosen }: ScopeProps) {
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChosen(next);
  };
  return (
    <fieldset className="ac-field">
      <legend>Projects</legend>
      <div className="seg tray">
        <button type="button" aria-pressed={!chosen} onClick={() => onChosen(null)}>
          Every project
        </button>
        <button type="button" aria-pressed={!!chosen} onClick={() => onChosen(chosen ?? new Set())}>
          Chosen projects
        </button>
      </div>
      {chosen && (
        <div className="ac-grid dialog-list">
          {projects.map((project) => (
            <label key={project.id} className="ac-check">
              <input type="checkbox" checked={chosen.has(project.id)} onChange={() => toggle(project.id)} />
              <span>{project.name}</span>
            </label>
          ))}
        </div>
      )}
      {chosen && <p className="dim">Projects created later are not added to chosen ones.</p>}
    </fieldset>
  );
}

interface Props {
  projects: readonly Project[];
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
  onDone: (said: string) => void;
}

export function InviteDialog({ projects, returnFocus, onClose, onDone }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState('');
  const [role, setRole] = useState<InviteRole>('reviewer');
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const change = useAccessChange(invite);
  const submit = async () => {
    const input = { entry: entry.trim(), role, ...(chosen && { projects: [...chosen] }) };
    const said = await change.run(input).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  const missing = !entry.trim() || chosen?.size === 0;
  return (
    <AccessSheet
      title="Invite by email"
      confirm="Add and copy sign-in link"
      busy={change.busy}
      incomplete={missing}
      problem={change.problem}
      initialFocus={field}
      returnFocus={returnFocus}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <label className="ac-field">
        <span className="ac-label">Email or @domain</span>
        <input
          ref={field}
          className="vw-input"
          type="text"
          value={entry}
          placeholder="name@example.com or @example.com"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setEntry(event.target.value)}
        />
        <span className="dim">No mail is sent. Copy the sign-in link to them after adding.</span>
      </label>
      <Roles role={role} onRole={setRole} />
      <Scope projects={projects} chosen={chosen} onChosen={setChosen} />
    </AccessSheet>
  );
}
