/* The Members tab: everyone who has signed in. Those with no access yet come first, each with Give
   access; below, the others with their installation role, their organisations and Block. */
import { useState } from 'react';
import { sendJson } from '../../app/api.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { GiveAccess, type Giving } from './GiveAccess.js';
import { memberLabel, problemOf, useAccessChange, useMembers, type Member } from './member-data.js';
import { MemberRow, WaitingRow, type MemberActions } from './MemberRow.js';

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

function useMemberActions(say: Say) {
  const [giving, setGiving] = useState<Giving>();
  const [blocking, setBlocking] = useState<Blocking>();
  const roles = useAccessChange(async ({ member, admin }: { member: Member; admin: boolean }) => {
    await patch(member, { installation: admin ? 'admin' : null });
    return `${memberLabel(member)} is ${admin ? 'now' : 'no longer'} an installation Admin.`;
  });
  const allowing = useAccessChange(async (member: Member) => {
    await patch(member, { blocked: false });
    return `${memberLabel(member)} may sign in again.`;
  });
  const actions: MemberActions = {
    give: (member, opener) => setGiving({ member, opener }),
    role: (member, admin) => {
      say('');
      void roles.run({ member, admin }).then(say, () => undefined);
    },
    block: (member, opener) => setBlocking({ member, opener }),
    allow: (member) => void allowing.run(member).then(say, () => undefined),
  };
  const problem = roles.problem || allowing.problem;
  return { actions, problem, giving, setGiving, blocking, setBlocking };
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
    <ul className="hp-list" aria-label="Everyone with access or blocked">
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

function Help({ owner, provider }: { owner: boolean; provider: string }) {
  return (
    <p className="dim ac-help">
      Everyone who signs in with {provider} appears here, and sees no project until an Admin gives them a role. Beetle
      Design stores no passwords and sends no mail.
      {!owner && ' Only the Owner gives or removes the Admin role.'}
    </p>
  );
}

/** The lists and their dialogs. `owner`: the viewer of this page is the Owner. */
export function Members({ owner, provider }: { owner: boolean; provider: string }) {
  const query = useMembers();
  const members = query.data?.members ?? [];
  const [said, setSaid] = useState('');
  const state = useMemberActions(setSaid);
  const problem = state.problem || (query.error ? problemOf(query.error) : '');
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
      <Waiting members={members.filter(waits)} actions={state.actions} />
      <Everyone members={members.filter((member) => !waits(member))} owner={owner} actions={state.actions} />
      <Help owner={owner} provider={provider} />
      {state.giving && (
        <GiveAccess giving={state.giving} owner={owner} onClose={() => state.setGiving(undefined)} onDone={setSaid} />
      )}
      {state.blocking && (
        <Block blocking={state.blocking} onClose={() => state.setBlocking(undefined)} onDone={setSaid} />
      )}
    </>
  );
}
