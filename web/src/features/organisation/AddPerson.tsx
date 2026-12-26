/* Add person: someone who has signed in. The installation picks them from a list. */
import { useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar.js';
import { DialogList } from '../../components/DialogList.js';
import {
  memberLabel,
  organisationsText,
  roleNames,
  useMembers,
  type Choice,
  type Member,
} from '../installation/member-data.js';
import { AddByEmail } from './AddByEmail.js';
import { AddSheet, useAdd, type AddProps } from './AddSheet.js';
import { grantsOf, useProjectsOf, type Picks } from './data.js';
import { grantable, ProjectRoles } from './RoleFields.js';

interface ListProps {
  people: readonly Member[];
  picked: string | undefined;
  onPick: (id: string) => void;
}

function PickList({ people, picked, onPick }: ListProps) {
  return (
    <DialogList label="People who have signed in" className="ac-picklist">
      {people.map((person) => (
        <li key={person.id}>
          <label className="ac-pickrow">
            <input type="radio" name="who" checked={picked === person.id} onChange={() => onPick(person.id)} />
            <div className="person">
              <Avatar person={{ name: memberLabel(person), kind: 'member' }} size="sm" />
              <div>
                <b>{memberLabel(person)}</b>
                <div className="dim ac-mail">
                  {person.name ? person.email : ''}
                  {!person.emailVerified && ' · email not verified'}
                </div>
              </div>
            </div>
            <span className="ac-tag">{organisationsText(person) || 'No access yet'}</span>
          </label>
        </li>
      ))}
    </DialogList>
  );
}

/** Those who can be added, those without access first, as the installation lists them. */
function useCandidates(organisation: string, wanted: string) {
  const members = useMembers().data?.members;
  const free = members?.filter(
    (m) => m.status === 'active' && !m.installation && !m.organisations.some((o) => o.id === organisation),
  );
  const text = wanted.trim().toLocaleLowerCase();
  const found = free?.filter((m) => `${m.name ?? ''} ${m.email ?? ''}`.toLocaleLowerCase().includes(text));
  return { known: members !== undefined, found: found ?? [] };
}

function RoleSeg({ role, owner, onRole }: { role: Choice; owner: boolean; onRole: (role: Choice) => void }) {
  const choices: Choice[] = [...grantable(owner), 'chosen'];
  return (
    <fieldset className="ac-field">
      <legend>Role</legend>
      <div className="seg tray" role="group" aria-label="Role">
        {choices.map((choice) => (
          <button key={choice} type="button" aria-pressed={role === choice} onClick={() => onRole(choice)}>
            {choice === 'chosen' ? 'Chosen projects' : roleNames[choice]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function RoleFor(props: Parameters<typeof RoleSeg>[0] & Parameters<typeof ProjectRoles>[0]) {
  return (
    <>
      <RoleSeg role={props.role} owner={props.owner} onRole={props.onRole} />
      {props.role === 'chosen' && (
        <ProjectRoles projects={props.projects} picks={props.picks} owner={props.owner} onPicks={props.onPicks} />
      )}
    </>
  );
}

function FromList(props: AddProps) {
  const search = useRef<HTMLInputElement>(null);
  const [wanted, setWanted] = useState('');
  const [chosenId, setChosenId] = useState<string>();
  const [role, setRole] = useState<Choice>('reviewer');
  const [picks, setPicks] = useState<Picks>({});
  const projects = useProjectsOf(props.organisation.id);
  const { known, found } = useCandidates(props.organisation.id, wanted);
  const picked = found.find((person) => person.id === chosenId) ?? found[0];
  const { add, busy, problem } = useAdd(props);
  const grants = grantsOf(picks);
  const submit = () => picked && void add({ id: picked.id, role, ...(role === 'chosen' && { projects: grants }) });
  return (
    <AddSheet
      {...props}
      busy={busy}
      incomplete={!picked || (role === 'chosen' && grants.length === 0)}
      problem={problem}
      initialFocus={search}
      onSubmit={submit}
    >
      <label className="ac-field">
        <span className="sr-only">Search people who have signed in</span>
        <input
          ref={search}
          className="vw-input"
          type="search"
          placeholder="Search people who have signed in"
          value={wanted}
          onChange={(event) => setWanted(event.target.value)}
        />
      </label>
      {found.length > 0 && <PickList people={found} picked={picked?.id} onPick={setChosenId} />}
      {known && found.length === 0 && (
        <p className="dim">{wanted ? 'Nobody matches.' : 'Everyone who has signed in is here already.'}</p>
      )}
      {/* A role is asked once there is somebody to give it. */}
      {picked && (
        <RoleFor
          role={role}
          owner={props.owner}
          onRole={setRole}
          projects={projects}
          picks={picks}
          onPicks={setPicks}
        />
      )}
    </AddSheet>
  );
}

export function AddPerson(props: AddProps & { installation: boolean }) {
  return props.installation ? <FromList {...props} /> : <AddByEmail {...props} />;
}
