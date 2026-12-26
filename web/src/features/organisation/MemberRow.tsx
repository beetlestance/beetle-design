import { Avatar } from '../../components/Avatar.js';
import { Picker, type Option } from '../../components/Picker.js';
import { memberLabel, roleHelp, roleNames, when, type Choice } from '../installation/member-data.js';
import { projectsText, type OrganisationMember, type Project } from './data.js';

export interface RowActions {
  pick: (member: OrganisationMember, choice: Choice, opener: HTMLElement) => void;
  projects: (member: OrganisationMember, opener: HTMLElement) => void;
  remove: (member: OrganisationMember, opener: HTMLElement) => void;
}

interface Props {
  member: OrganisationMember;
  organisation: string;
  owner: boolean;
  projects: readonly Project[];
  actions: RowActions;
}

/** The Owner and installation Admins are fixed for everyone; anyone holding Admin, for all but the Owner. */
const locked = ({ member, owner }: Props) =>
  member.installation !== null ||
  (!owner && (member.role === 'admin' || member.projects.some((project) => project.role === 'admin')));

function fixedRole({ installation, role }: OrganisationMember): string {
  if (installation) return installation === 'owner' ? 'Owner' : 'Installation Admin';
  return role ? roleNames[role] : 'Chosen projects';
}

function Role(props: Props) {
  const { member, owner, actions } = props;
  if (locked(props))
    return (
      <span className="ac-fixed" title={member.installation ? undefined : 'Only the Owner changes an Admin'}>
        {fixedRole(member)}
      </span>
    );
  const off = owner ? undefined : 'Only the Owner gives the Admin role';
  const options: Option<Choice>[] = [
    { value: 'admin', name: 'Admin', help: roleHelp.admin, off, offStatus: 'Owner only' },
    { value: 'reviewer', name: 'Reviewer', help: roleHelp.reviewer },
    { value: 'viewer', name: 'Viewer', help: roleHelp.viewer },
    { value: 'chosen', name: 'Chosen projects', help: 'No access except the projects you pick' },
  ];
  return (
    <Picker
      label={`Role of ${memberLabel(member)}`}
      value={member.role ?? 'chosen'}
      options={options}
      className={member.role ? undefined : 'is-wide-pick'}
      onPick={(choice, opener) => actions.pick(member, choice, opener)}
    />
  );
}

/** Everything through one role is a fact; projects with roles of their own open to be changed. */
function Projects(props: Props) {
  const { member, projects, actions } = props;
  const text = projectsText(member, projects);
  if (locked(props) || (member.role && member.projects.length === 0)) return <span className="dim">{text}</span>;
  return (
    <button type="button" className="ac-link" onClick={(event) => actions.projects(member, event.currentTarget)}>
      {text}
    </button>
  );
}

export function MemberRow(props: Props) {
  const { member, organisation, actions } = props;
  const seen = member.you || member.lastSeenAt ? 'Last seen ' : '';
  return (
    <li className="ac-row ac-org">
      <div className="person">
        <Avatar person={{ name: memberLabel(member), kind: 'member' }} size="sm" />
        <div>
          <b>
            {memberLabel(member)}
            {member.you ? ' (you)' : ''}
          </b>
          <div className="dim ac-mail">{member.name ? member.email : ''}</div>
        </div>
      </div>
      <div className="ac-role">
        <Role {...props} />
      </div>
      <div className="ac-proj">
        <Projects {...props} />
      </div>
      <div className="dim ac-seenat">
        <span className="ac-narrow">{seen}</span>
        {member.you ? 'Now' : when(member.lastSeenAt)}
      </div>
      <div className="ac-acts">
        {!locked(props) && (
          <button
            type="button"
            className="btn plain"
            aria-label={`Remove ${memberLabel(member)} from ${organisation}`}
            onClick={(event) => actions.remove(member, event.currentTarget)}
          >
            Remove
          </button>
        )}
      </div>
    </li>
  );
}
