import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/Avatar.js';
import { Picker, type Option } from '../../components/Picker.js';
import { memberLabel, organisationRole, when, type Member } from './member-data.js';

export interface MemberActions {
  give: (member: Member, opener: HTMLElement) => void;
  role: (member: Member, admin: boolean, opener: HTMLElement) => void;
  block: (member: Member, opener: HTMLElement) => void;
  allow: (member: Member) => void;
  remove: (member: Member, opener: HTMLElement) => void;
}

function Person({ member }: { member: Member }) {
  return (
    <div className="person">
      <Avatar person={{ name: memberLabel(member), kind: 'member' }} size="sm" />
      <div>
        <div className="ac-name">
          <b>
            {memberLabel(member)}
            {member.you ? ' (you)' : ''}
          </b>
          {!member.emailVerified && member.email && <span className="ac-flag">Email not verified</span>}
        </div>
        <div className="dim ac-mail">{member.name ? member.email : ''}</div>
      </div>
    </div>
  );
}

/** "today, 09:12" inside a sentence. */
const since = (at: string | null) => when(at).replace(/^(Today|Yesterday|Never)/, (day) => day.toLowerCase());

function RemoveButton({ member, actions }: { member: Member; actions: MemberActions }) {
  return (
    <button
      type="button"
      className="btn plain"
      aria-haspopup="dialog"
      aria-label={`Remove ${memberLabel(member)}`}
      onClick={(event) => actions.remove(member, event.currentTarget)}
    >
      Remove
    </button>
  );
}

export function WaitingRow({ member, actions }: { member: Member; actions: MemberActions }) {
  return (
    <li className="ac-row ac-wait">
      <Person member={member} />
      <div className="dim">First signed in {since(member.firstSeenAt)}</div>
      <div className="ac-acts">
        {!member.you && <RemoveButton member={member} actions={actions} />}
        <button
          type="button"
          className="btn ghost"
          aria-haspopup="dialog"
          aria-label={`Give access to ${memberLabel(member)}`}
          onClick={(event) => actions.give(member, event.currentTarget)}
        >
          Give access
        </button>
      </div>
    </li>
  );
}

export function BlockedRow({ member, actions }: { member: Member; actions: MemberActions }) {
  return (
    <li className="ac-row ac-wait">
      <Person member={member} />
      <div className="dim">Last seen {since(member.lastSeenAt)}</div>
      <div className="ac-acts">
        <RemoveButton member={member} actions={actions} />
        <button
          type="button"
          className="btn ghost"
          aria-label={`Allow again: ${memberLabel(member)}`}
          onClick={() => actions.allow(member)}
        >
          Allow again
        </button>
      </div>
    </li>
  );
}

interface Props {
  member: Member;
  owner: boolean;
  actions: MemberActions;
}

const roles: Option<'admin' | 'none'>[] = [
  { value: 'admin', name: 'Admin', help: 'Every organisation. Their organisation and project roles are cleared.' },
  { value: 'none', name: 'Set by organisation', help: 'Only the roles they have in each organisation and project.' },
];

/** The installation role: the Owner's to give; fixed text for everyone else. */
function InstallationRole({ member, owner, actions }: Props) {
  if (member.installation === 'owner') return <span className="ac-fixed">Owner</span>;
  return (
    <>
      {owner ? (
        <Picker
          label={`Installation role of ${memberLabel(member)}`}
          value={member.installation ?? 'none'}
          options={roles}
          onPick={(role, opener) => actions.role(member, role === 'admin', opener)}
        />
      ) : (
        <span className="ac-fixed" title="Only the Owner changes an Admin">
          {member.installation ? 'Admin' : 'Set by organisation'}
        </span>
      )}
    </>
  );
}

function Organisations({ member }: { member: Member }) {
  if (member.installation) return <span>Every organisation</span>;
  // Their role there is changed on that organisation's own Members.
  return (
    <span>
      {member.organisations.map((organisation, i) => (
        <Fragment key={organisation.id}>
          {i > 0 && ' · '}
          <Link className="ac-link" to={`/organisations/${encodeURIComponent(organisation.id)}`}>
            {organisation.name}
          </Link>
          {`: ${organisationRole(organisation)}`}
        </Fragment>
      ))}
    </span>
  );
}

/** Block for whoever this person may block, never themselves. */
function Action({ member, owner, actions }: Props) {
  if (member.you || member.installation === 'owner' || (!owner && member.installation)) return null;
  return (
    <button
      type="button"
      className="btn plain"
      aria-label={`Block ${memberLabel(member)}`}
      onClick={(event) => actions.block(member, event.currentTarget)}
    >
      Block
    </button>
  );
}

export function MemberRow(props: Props) {
  const { member } = props;
  return (
    <li className="ac-row ac-all">
      <Person member={member} />
      <div className="ac-role">
        <InstallationRole {...props} />
      </div>
      <div className="ac-proj">
        <Organisations member={member} />
      </div>
      <div className="dim ac-seenat">{member.you ? 'Now' : when(member.lastSeenAt)}</div>
      <div className="ac-acts">
        <Action {...props} />
      </div>
    </li>
  );
}
