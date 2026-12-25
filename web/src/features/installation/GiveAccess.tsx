/* Give access: an organisation, a role, and every project of it or chosen ones. */
import { useRef, useState } from 'react';
import { useAccount } from '../../app/account.js';
import { useOpenOrganisation } from '../../app/organisations.js';
import { AccessSheet } from '../../components/AccessSheet.js';
import { Picker } from '../../components/Picker.js';
import { addMember, useProjectsOf, type Addition } from '../organisation/data.js';
import { RoleRadios, Scope } from '../organisation/RoleFields.js';
import { memberLabel, useAccessChange, type Member, type ProjectRole } from './member-data.js';

export interface Giving {
  member: Member;
  opener: HTMLElement;
}

interface Props {
  giving: Giving;
  owner: boolean;
  onClose: () => void;
  onDone: (said: string) => void;
}

function additionOf(id: string, role: ProjectRole, chosen: ReadonlySet<string> | null): Addition {
  if (!chosen) return { id, role };
  return { id, role: 'chosen', projects: [...chosen].map((project) => ({ id: project, role })) };
}

export function GiveAccess({ giving, owner, onClose, onDone }: Props) {
  const { member } = giving;
  const organisations = useAccount().data?.organisations ?? [];
  const open = useOpenOrganisation();
  const [picked, setPicked] = useState<string>();
  const [role, setRole] = useState<ProjectRole>('reviewer');
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const organisation = picked ?? open?.id ?? '';
  const projects = useProjectsOf(organisation);
  const field = useRef<HTMLInputElement>(null);
  const change = useAccessChange(async () => {
    await addMember(organisation, additionOf(member.id, role, chosen));
    return `Gave ${memberLabel(member)} access.`;
  });
  const submit = async () => {
    const said = await change.run(undefined).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  return (
    <AccessSheet
      title={`Give ${memberLabel(member)} access`}
      confirm="Give access"
      busy={change.busy}
      incomplete={!organisation || chosen?.size === 0}
      problem={change.problem}
      initialFocus={field}
      returnFocus={() => (giving.opener.isConnected ? giving.opener : document.querySelector('main h1'))}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {!member.emailVerified && <p className="dim">The sign-in provider did not confirm this email address.</p>}
      <div className="ac-field">
        <span className="ac-label">Organisation</span>
        <Picker
          label="Organisation"
          value={organisation}
          options={organisations.map((o) => ({ value: o.id, name: o.name }))}
          onPick={(next) => {
            setPicked(next);
            // Projects ticked in one organisation are not in another.
            setChosen((now) => now && new Set());
          }}
        />
      </div>
      <RoleRadios role={role} owner={owner} onRole={setRole} />
      <Scope projects={projects} chosen={chosen} onChosen={setChosen} />
    </AccessSheet>
  );
}
