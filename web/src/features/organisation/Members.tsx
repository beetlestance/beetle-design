/* An organisation's Members: a row a person, with their role on it, the projects and Remove. */
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { memberLabel, problemOf, roleNames, useAccessChange, type Choice } from '../installation/member-data.js';
import { ChosenProjects, type Picking } from './ChosenProjects.js';
import { changeMember, removeMember, useOrganisationMembers, useProjectsOf, type OrganisationMember } from './data.js';
import { MemberRow, type RowActions } from './MemberRow.js';

interface Removing {
  member: OrganisationMember;
  opener: HTMLElement;
}

interface Organisation {
  id: string;
  name: string;
}

interface RemoveProps {
  organisation: Organisation;
  removing: Removing;
  onClose: () => void;
  onDone: (said: string) => void;
}

function Remove({ organisation, removing, onClose, onDone }: RemoveProps) {
  const { member, opener } = removing;
  const change = useAccessChange(async () => {
    await removeMember(organisation.id, member.id);
    return `Removed ${memberLabel(member)} from ${organisation.name}.`;
  });
  const confirm = async () => {
    const said = await change.run(undefined).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  return (
    <ConfirmDialog
      title={`Remove ${memberLabel(member)} from ${organisation.name}?`}
      confirm="Remove"
      busyLabel="Removing"
      busy={change.busy}
      problem={change.problem}
      onConfirm={() => void confirm()}
      onCancel={onClose}
      returnFocus={() => (opener.isConnected ? opener : document.querySelector('main h1'))}
    >
      <p>Their access to this organisation and its projects ends now.</p>
      <p>They can still sign in. Comments and decisions are kept, under their name.</p>
    </ConfirmDialog>
  );
}

function useRowActions(organisation: Organisation, say: (said: string) => void) {
  const [picking, setPicking] = useState<Picking>();
  const [removing, setRemoving] = useState<Removing>();
  const roles = useAccessChange(async ({ member, role }: { member: OrganisationMember; role: Choice }) => {
    await changeMember(organisation.id, member.id, { role });
    return `${memberLabel(member)} is now ${role === 'chosen' ? 'on chosen projects' : roleNames[role]}.`;
  });
  const actions: RowActions = {
    pick: (member, choice, opener) => {
      say('');
      // Chosen projects are picked in the dialog, which saves both together.
      if (choice === 'chosen') return setPicking({ member, role: choice, opener });
      void roles.run({ member, role: choice }).then(say, () => undefined);
    },
    projects: (member, opener) => setPicking({ member, role: member.role ?? 'chosen', opener }),
    remove: (member, opener) => setRemoving({ member, opener }),
  };
  return { actions, problem: roles.problem, picking, setPicking, removing, setRemoving };
}

export function Members({ organisation, owner }: { organisation: Organisation; owner: boolean }) {
  const query = useOrganisationMembers(organisation.id);
  const projects = useProjectsOf(organisation.id);
  const [said, setSaid] = useState('');
  const state = useRowActions(organisation, setSaid);
  const unread = query.error ? problemOf(query.error) : '';
  const problem = state.problem ? `Not saved: ${state.problem}` : unread;
  return (
    <>
      <p className="sr-only" role="status">
        {said}
      </p>
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
      <ul className="hp-list" aria-label={`Members of ${organisation.name}`}>
        <li className="ac-row ac-org ac-th" aria-hidden="true">
          <span>Person</span>
          <span>Role</span>
          <span>Projects</span>
          <span>Last seen</span>
          <span />
        </li>
        {query.data?.members.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            organisation={organisation.name}
            owner={owner}
            projects={projects}
            actions={state.actions}
          />
        ))}
      </ul>
      {state.picking && (
        <ChosenProjects
          organisation={organisation.id}
          picking={state.picking}
          projects={projects}
          owner={owner}
          onClose={() => state.setPicking(undefined)}
          onDone={setSaid}
        />
      )}
      {state.removing && (
        <Remove
          organisation={organisation}
          removing={state.removing}
          onClose={() => state.setRemoving(undefined)}
          onDone={setSaid}
        />
      )}
    </>
  );
}
