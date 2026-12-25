import { Avatar } from '../../components/Avatar.js';
import { RolePicker } from './RolePicker.js';
import {
  day,
  holdsAdmin,
  memberLabel,
  projectsText,
  roleNames,
  when,
  type Choice,
  type Member,
  type Project,
} from './member-data.js';

export interface MemberActions {
  pick: (member: Member, choice: Choice, opener: HTMLElement) => void;
  projects: (member: Member, opener: HTMLElement) => void;
  remove: (member: Member, opener: HTMLElement) => void;
  allow: (member: Member) => void;
}

function note(member: Member): string {
  if (member.status === 'invited') {
    return `Invited ${member.invitedAt ? day.format(new Date(member.invitedAt)) : ''} · has not signed in`;
  }
  if (member.status === 'blocked') return 'Blocked: a domain admits them, their removal does not';
  return member.name ? (member.email ?? '') : '';
}

function Person({ member }: { member: Member }) {
  const mark = member.status === 'invited' ? '?' : memberLabel(member);
  return (
    <div className="person">
      <Avatar person={{ name: mark, kind: 'member' }} size="sm" />
      <div>
        <b>
          {memberLabel(member)}
          {member.you ? ' (you)' : ''}
        </b>
        <div className="dim">{note(member)}</div>
      </div>
    </div>
  );
}

interface Props {
  member: Member;
  owner: boolean;
  projects: readonly Project[];
  actions: MemberActions;
}

/** The Owner is fixed for everyone; an Admin is fixed for anyone but the Owner. */
const locked = ({ member, owner }: Props) => member.role === 'owner' || (!owner && holdsAdmin(member));

function Role(props: Props) {
  const { member, owner, actions } = props;
  if (member.status === 'blocked')
    return (
      <button type="button" className="btn ghost" onClick={() => actions.allow(member)}>
        Allow again
      </button>
    );
  if (locked(props)) {
    const fixed = member.role === 'owner' ? 'Owner' : member.role ? roleNames[member.role] : 'Chosen projects';
    return (
      <span className="ac-fixed" title={member.role === 'owner' ? undefined : 'Only the Owner changes an Admin'}>
        {fixed}
      </span>
    );
  }
  return <RolePicker member={member} owner={owner} onPick={(choice, opener) => actions.pick(member, choice, opener)} />;
}

function Projects(props: Props) {
  const { member, projects, actions } = props;
  if (member.status === 'blocked') return <span className="dim">No access</span>;
  const text = projectsText(member, projects);
  if (locked(props) || member.role === 'admin') return <span className="dim">{text}</span>;
  return (
    <button type="button" className="ac-link" onClick={(event) => actions.projects(member, event.currentTarget)}>
      {text}
    </button>
  );
}

export function MemberRow(props: Props) {
  const { member, actions } = props;
  return (
    <li className="ac-row ac-members">
      <Person member={member} />
      <div className="ac-role">
        <Role {...props} />
      </div>
      <div className="ac-proj">
        <Projects {...props} />
      </div>
      <div className="dim ac-seenat">
        <span className="ac-narrow">{member.you || !member.lastSeenAt ? '' : 'Last seen '}</span>
        {member.you ? 'Now' : when(member.lastSeenAt)}
      </div>
      <div className="ac-acts">
        {!locked(props) && member.status !== 'blocked' && (
          <button
            type="button"
            className="btn plain"
            aria-label={`Remove ${memberLabel(member)}`}
            onClick={(event) => actions.remove(member, event.currentTarget)}
          >
            Remove
          </button>
        )}
      </div>
    </li>
  );
}
