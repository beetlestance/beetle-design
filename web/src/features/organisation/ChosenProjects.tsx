import { useRef, useState } from 'react';
import { AccessSheet } from '../../components/AccessSheet.js';
import { memberLabel, useAccessChange, type Choice } from '../installation/member-data.js';
import { changeMember, grantsOf, type OrganisationMember, type Picks, type Project } from './data.js';
import { ProjectRoles } from './RoleFields.js';

export interface Picking {
  member: OrganisationMember;
  /** What the person holds on the whole organisation after saving. */
  role: Choice;
  opener: HTMLElement;
}

interface Props {
  organisation: string;
  picking: Picking;
  projects: readonly Project[];
  owner: boolean;
  onClose: () => void;
  onDone: (said: string) => void;
}

/** One person's role on each project of the organisation. */
export function ChosenProjects({ organisation, picking, projects, owner, onClose, onDone }: Props) {
  const { member, role } = picking;
  const first = useRef<HTMLButtonElement>(null);
  const [picks, setPicks] = useState<Picks>(() => Object.fromEntries(member.projects.map((p) => [p.id, p.role])));
  const change = useAccessChange(async () => {
    await changeMember(organisation, member.id, { role, projects: grantsOf(picks) });
    return `Saved the projects of ${memberLabel(member)}.`;
  });
  const submit = async () => {
    const said = await change.run(undefined).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  return (
    <AccessSheet
      title={`${memberLabel(member)}: ${role === 'chosen' ? 'chosen projects' : 'projects'}`}
      confirm="Save"
      busy={change.busy}
      problem={change.problem}
      initialFocus={first}
      returnFocus={() => picking.opener}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {role === 'chosen' && <p>No access except the projects you pick.</p>}
      <ProjectRoles
        projects={projects}
        picks={picks}
        owner={owner}
        every={role === 'chosen' ? undefined : role}
        onPicks={setPicks}
      />
    </AccessSheet>
  );
}
