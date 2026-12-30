/* The Members tab: everyone who has signed in and is not removed. Those with no access yet come
   first, each with Remove and Give access; then the others with their installation role, their
   organisations and Block; last the blocked, with Remove and Allow again. */
import { useState } from 'react';
import { deletePath, sendJson } from '../../app/api.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { GiveAccess, type Giving } from './GiveAccess.js';
import { memberLabel, problemOf, useAccessChange, useMembers, type Member } from './member-data.js';
import { BlockedRow, MemberRow, WaitingRow, type MemberActions } from './MemberRow.js';

const patch = (member: Member, change: { installation: 'admin' | null } | { blocked: boolean }) =>
  sendJson('PATCH', `/members/${encodeURIComponent(member.id)}`, change);

interface Blocking {
  member: Member;
  opener: HTMLElement;
}

function Block({ blocking, onClose, onDone }: { blocking: Blocking; onClose: () => void; onDone: Say }) {
  const { member, opener } = blocking;
  const change = useAccessChange(async () => {
    await patch(member, { blocked: true });
    return `Blocked ${memberLabel(member)}.`;
  });
  const confirm = async () => {
    const said = await change.run(undefined).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  return (
    <ConfirmDialog
      title={`Block ${memberLabel(member)}?`}
      confirm="Block"
      busyLabel="Blocking"
      busy={change.busy}
      problem={change.problem}
      onConfirm={() => void confirm()}
      onCancel={onClose}
      returnFocus={() => (opener.isConnected ? opener : document.querySelector('main h1'))}
    >
      <p>They are signed out, every role is removed and their tokens are revoked.</p>
      <p>They stay blocked at the next sign-in. Comments and decisions are kept, under their name.</p>
    </ConfirmDialog>
  );
}

type Say = (said: string) => void;

/** A blocked person loses the block with the row; one with no access is only signed out. */
function Remove({ removing, onClose, onDone }: { removing: Blocking; onClose: () => void; onDone: Say }) {
  const { member, opener } = removing;
  const change = useAccessChange(async () => {
    await deletePath(`/members/${encodeURIComponent(member.id)}`);
    return `Removed ${memberLabel(member)}.`;
  });
  const confirm = async () => {
    const said = await change.run(undefined).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  return (
    <ConfirmDialog
      title={`Remove ${memberLabel(member)}?`}
      confirm="Remove"
      busyLabel="Removing"
      busy={change.busy}
      problem={change.problem}
      onConfirm={() => void confirm()}
      onCancel={onClose}
      returnFocus={() => (opener.isConnected ? opener : document.querySelector('main h1'))}
    >
      {member.status === 'blocked' ? (
        <>
          <p>
            They leave this list and are no longer blocked. If they sign in again, they are listed here with no access.
          </p>
          <p>Comments and decisions are kept, under their name.</p>
        </>
      ) : (
        <p>They are signed out and leave this list. If they sign in again, they are listed here with no access.</p>
      )}
    </ConfirmDialog>
  );
}

interface Changing {
  member: Member;
  admin: boolean;
  opener: HTMLElement;
}

const changeRole = async ({ member, admin }: Pick<Changing, 'member' | 'admin'>) => {
  await patch(member, { installation: admin ? 'admin' : null });
  return `${memberLabel(member)} is ${admin ? 'now' : 'no longer'} an installation Admin.`;
};

/** Giving or taking the Admin role takes the person's other roles: said before it is done. */
const losesRoles = ({ member, admin }: Changing) => !admin || member.organisations.length > 0;

function RoleChange({ changing, onClose, onDone }: { changing: Changing; onClose: () => void; onDone: Say }) {
  const { member, admin, opener } = changing;
  const change = useAccessChange(changeRole);
  const confirm = async () => {
    const said = await change.run(changing).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  const name = memberLabel(member);
  return (
    <ConfirmDialog
      title={admin ? `Make ${name} an installation Admin?` : `Remove the Admin role from ${name}?`}
      confirm={admin ? 'Make Admin' : 'Remove Admin'}
      busyLabel="Saving"
      busy={change.busy}
      problem={change.problem}
      onConfirm={() => void confirm()}
      onCancel={onClose}
      returnFocus={() => (opener.isConnected ? opener : document.querySelector('main h1'))}
    >
      {admin ? (
        <p>Their organisation and project roles are cleared. An Admin holds every organisation.</p>
      ) : (
        <>
          <p>They are left with no access and see no project until they are given a role again.</p>
          <p>Any tokens they have are revoked.</p>
        </>
      )}
    </ConfirmDialog>
  );
}

function useMemberActions(say: Say) {
  const [giving, setGiving] = useState<Giving>();
  const [blocking, setBlocking] = useState<Blocking>();
  const [changing, setChanging] = useState<Changing>();
  const [removing, setRemoving] = useState<Blocking>();
  const roles = useAccessChange(changeRole);
  const allowing = useAccessChange(async (member: Member) => {
    await patch(member, { blocked: false });
    return `${memberLabel(member)} may sign in again.`;
  });
  const actions: MemberActions = {
    give: (member, opener) => setGiving({ member, opener }),
    role: (member, admin, opener) => {
      say('');
      const asked = { member, admin, opener };
      if (losesRoles(asked)) return setChanging(asked);
      void roles.run(asked).then(say, () => undefined);
    },
    block: (member, opener) => setBlocking({ member, opener }),
    remove: (member, opener) => {
      say('');
      setRemoving({ member, opener });
    },
    allow: (member) => void allowing.run(member).then(say, () => undefined),
  };
  const problem = roles.problem || allowing.problem;
  const dialogs = { giving, setGiving, blocking, setBlocking, changing, setChanging, removing, setRemoving };
  return { actions, problem, ...dialogs };
}

const waits = (member: Member) =>
  member.status === 'active' && !member.installation && member.organisations.length === 0;

function Waiting({ members, actions }: { members: readonly Member[]; actions: MemberActions }) {
  if (members.length === 0) return null;
  return (
    <>
      <h2 className="ac-h2 is-first">
        No access yet <span className="dim">{members.length.toLocaleString()}</span>
      </h2>
      <ul className="hp-list" aria-label="No access yet">
        {members.map((member) => (
          <WaitingRow key={member.id} member={member} actions={actions} />
        ))}
      </ul>
      <h2 className="ac-h2">Everyone else</h2>
    </>
  );
}

function Everyone(props: { members: readonly Member[]; owner: boolean; actions: MemberActions }) {
  return (
    <ul className="hp-list" aria-label="Everyone with access">
      <li className="ac-row ac-all ac-th" aria-hidden="true">
        <span>Person</span>
        <span>Installation</span>
        <span>Organisations</span>
        <span>Last seen</span>
        <span />
      </li>
      {props.members.map((member) => (
        <MemberRow key={member.id} member={member} owner={props.owner} actions={props.actions} />
      ))}
    </ul>
  );
}

function Blocked({ members, actions }: { members: readonly Member[]; actions: MemberActions }) {
  if (members.length === 0) return null;
  return (
    <>
      <h2 className="ac-h2">
        Blocked <span className="dim">{members.length.toLocaleString()}</span>
      </h2>
      <ul className="hp-list" aria-label="Blocked">
        {members.map((member) => (
          <BlockedRow key={member.id} member={member} actions={actions} />
        ))}
      </ul>
    </>
  );
}

function Help({ provider, unverified }: { provider: string; unverified: boolean }) {
  return (
    <>
      {unverified && <p className="dim ac-help">The sign-in provider did not confirm this email address.</p>}
      <p className="dim ac-help">
        Everyone who signs in with {provider} appears here, and sees no project until an Admin gives them a role. Beetle
        Design stores no passwords and sends no mail.
      </p>
    </>
  );
}

const isUnverified = (member: Member) => !member.emailVerified && member.email !== null;

function Lists({ members, owner, actions }: { members: readonly Member[]; owner: boolean; actions: MemberActions }) {
  const active = members.filter((member) => member.status !== 'blocked');
  return (
    <>
      <Waiting members={active.filter(waits)} actions={actions} />
      <Everyone members={active.filter((member) => !waits(member))} owner={owner} actions={actions} />
      <Blocked members={members.filter((member) => member.status === 'blocked')} actions={actions} />
    </>
  );
}

function Dialogs({
  state,
  owner,
  onDone,
}: {
  state: ReturnType<typeof useMemberActions>;
  owner: boolean;
  onDone: Say;
}) {
  return (
    <>
      {state.giving && (
        <GiveAccess giving={state.giving} owner={owner} onClose={() => state.setGiving(undefined)} onDone={onDone} />
      )}
      {state.changing && (
        <RoleChange changing={state.changing} onClose={() => state.setChanging(undefined)} onDone={onDone} />
      )}
      {state.blocking && (
        <Block blocking={state.blocking} onClose={() => state.setBlocking(undefined)} onDone={onDone} />
      )}
      {state.removing && (
        <Remove removing={state.removing} onClose={() => state.setRemoving(undefined)} onDone={onDone} />
      )}
    </>
  );
}

/** The lists and their dialogs. `owner`: the viewer of this page is the Owner. */
export function Members({ owner, provider }: { owner: boolean; provider: string }) {
  const query = useMembers();
  const members = query.data?.members ?? [];
  const [said, setSaid] = useState('');
  const state = useMemberActions(setSaid);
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
      {!owner && <p className="ac-help is-over">Only the Owner gives or removes the Admin role.</p>}
      <Lists members={members} owner={owner} actions={state.actions} />
      <Help provider={provider} unverified={members.some(isUnverified)} />
      <Dialogs state={state} owner={owner} onDone={setSaid} />
    </>
  );
}
