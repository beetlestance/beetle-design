/* Add person for an organisation's own Admin: they type the exact email and learn only whether it
   can be added. */
import { useEffect, useRef, useState } from 'react';
import { problemOf, type ProjectRole } from '../installation/member-data.js';
import { AddSheet, useAdd, type AddProps } from './AddSheet.js';
import { canBeAdded, useProjectsOf } from './data.js';
import { RoleRadios, Scope } from './RoleFields.js';

type Looked = { email: string; addable: boolean } | { email: string; failed: string };

/** Asks about a whole address once typing pauses: the installation limits how often. */
function useLookup(organisation: string, typed: string) {
  const [looked, setLooked] = useState<Looked>();
  const email = typed.trim();
  useEffect(() => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return undefined;
    const timer = setTimeout(() => {
      canBeAdded(organisation, email).then(
        (addable) => setLooked({ email, addable }),
        (error: unknown) => setLooked({ email, failed: problemOf(error) }),
      );
    }, 700);
    return () => clearTimeout(timer);
  }, [organisation, email]);
  return looked?.email === email ? looked : undefined;
}

function Said({ looked }: { looked: Looked }) {
  if ('failed' in looked) return <span className="ac-no">{looked.failed}</span>;
  if (!looked.addable) return <span className="ac-no">No one can be added with this address.</span>;
  return <span className="ac-ok">This person can be added.</span>;
}

export function AddByEmail(props: AddProps) {
  const field = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ProjectRole>('reviewer');
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const projects = useProjectsOf(props.organisation.id);
  const looked = useLookup(props.organisation.id, email);
  const addable = looked !== undefined && 'addable' in looked && looked.addable;
  const { add, busy, problem } = useAdd(props);
  const submit = () => {
    const scope = chosen ? { role: 'chosen' as const, projects: [...chosen].map((id) => ({ id, role })) } : { role };
    void add({ email: email.trim(), ...scope });
  };
  return (
    <AddSheet
      {...props}
      busy={busy}
      incomplete={!addable || chosen?.size === 0}
      problem={problem}
      initialFocus={field}
      onSubmit={submit}
    >
      <label className="ac-field">
        <span className="ac-label">Their email, exactly</span>
        <input
          ref={field}
          className="vw-input"
          type="email"
          value={email}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setEmail(event.target.value)}
        />
        <span role="status">{looked && <Said looked={looked} />}</span>
      </label>
      <RoleRadios role={role} owner={props.owner} onRole={setRole} />
      <Scope projects={projects} chosen={chosen} onChosen={setChosen} />
    </AddSheet>
  );
}
