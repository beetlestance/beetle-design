/* The Members tab (decision 022, stage 3): people and invited emails with their role and projects,
   and the domains that admit others. An Admin sees the same list with the Owner and Admins fixed. */
import { useRef, useState } from 'react';
import { sendJson } from '../../app/api.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { useProjects } from '../home/useProjects.js';
import { InviteDialog } from './InviteDialog.js';
import { MemberRow, type MemberActions } from './MemberRow.js';
import { ProjectsDialog, type Picking } from './ProjectsDialog.js';
import {
  day,
  memberLabel,
  plural,
  removeMember,
  removeRule,
  roleNames,
  useAccessChange,
  useMembers,
  useRules,
  type Member,
  type Project,
  type ProjectRole,
  type Rule,
} from './member-data.js';

interface Removing {
  title: string;
  lines: string[];
  act: () => Promise<string>;
  opener: HTMLElement;
}

const removingMember = (member: Member, opener: HTMLElement): Removing => ({
  title: `Remove ${memberLabel(member)}?`,
  lines: [
    'They are signed out and access ends now.',
    `${plural(member.sessions, 'browser', 'browsers')} signed out. Comments and decisions are kept, under their name.`,
  ],
  act: () => removeMember(member),
  opener,
});

const removingRule = (rule: Rule, opener: HTMLElement): Removing => ({
  title: `Remove @${rule.value}?`,
  lines: [
    `${plural(rule.sessionsEnding, 'browser', 'browsers')} signed in through it ${rule.sessionsEnding === 1 ? 'is' : 'are'} signed out now.`,
    'Anyone who also matches another rule, or has a role of their own, keeps access.',
  ],
  act: () => removeRule(rule),
  opener,
});

function Remove({ removing, onClose, onDone }: { removing: Removing; onClose: () => void; onDone: Say }) {
  const change = useAccessChange(removing.act);
  const confirm = async () => {
    const said = await change.run(undefined).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  return (
    <ConfirmDialog
      title={removing.title}
      confirm="Remove"
      busyLabel="Removing"
      busy={change.busy}
      problem={change.problem}
      onConfirm={() => void confirm()}
      onCancel={onClose}
      returnFocus={() => (removing.opener.isConnected ? removing.opener : document.querySelector('main h1'))}
    >
      {removing.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </ConfirmDialog>
  );
}

type Say = (said: string) => void;

const ruleRole = (rule: Rule, projects: readonly Project[]) => {
  if (!rule.projects) return `${roleNames[rule.role]} on every project`;
  const named = rule.projects.map(
    (p: { id: string; role: ProjectRole }) =>
      `${projects.find((found) => found.id === p.id)?.name ?? p.id}: ${roleNames[p.role]}`,
  );
  return named.join(' · ') || 'No projects';
};

interface RulesProps {
  rules: readonly Rule[];
  projects: readonly Project[];
  onRemove: (removing: Removing) => void;
}

/** Domains that admit every verified email at them. */
function Domains({ rules, projects, onRemove }: RulesProps) {
  if (rules.length === 0) return null;
  return (
    <>
      <h2 className="ac-h2">
        Who else may sign in <span className="dim">· by domain</span>
      </h2>
      <ul className="hp-list">
        {rules.map((rule) => (
          <li key={rule.id} className="ac-row ac-rules">
            <div>
              <b>@{rule.value}</b>
              <div className="dim">
                Every verified email at {rule.value}, not its subdomains · {plural(rule.people, 'person', 'people')}{' '}
                signed in
              </div>
            </div>
            <div>{ruleRole(rule, projects)}</div>
            <div className="dim">Added {day.format(new Date(rule.createdAt))}</div>
            <button
              type="button"
              className="btn plain"
              aria-label={`Remove @${rule.value}`}
              onClick={(event) => onRemove(removingRule(rule, event.currentTarget))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The role picker's change; "Chosen projects" is made in the person's projects dialog. */
function useRoleChange() {
  return useAccessChange(async ({ member, role }: { member: Member; role: ProjectRole }) => {
    await sendJson('PATCH', `/members/${encodeURIComponent(member.id)}`, { role });
    return `${memberLabel(member)} is now ${roleNames[role]} on every project.`;
  });
}

const allow = async (member: Member) => {
  await sendJson('PATCH', `/members/${encodeURIComponent(member.id)}`, { blocked: false });
  return `${memberLabel(member)} may sign in again.`;
};

function useMemberActions(say: Say) {
  const [picking, setPicking] = useState<Picking>();
  const [removing, setRemoving] = useState<Removing>();
  const roles = useRoleChange();
  const allowing = useAccessChange(allow);
  const actions: MemberActions = {
    pick: (member, choice, opener) => {
      say('');
      if (choice === 'chosen') return setPicking({ member, chosenOnly: true, opener });
      void roles.run({ member, role: choice }).then(say, () => undefined);
    },
    projects: (member, opener) => setPicking({ member, chosenOnly: !member.role, opener }),
    remove: (member, opener) => setRemoving(removingMember(member, opener)),
    allow: (member) => void allowing.run(member).then(say, () => undefined),
  };
  const problem = roles.problem || allowing.problem;
  return { actions, problem, picking, setPicking, removing, setRemoving };
}

function Help({ owner, provider }: { owner: boolean; provider: string }) {
  return (
    <p className="dim ac-help">
      {owner
        ? `A person’s own role replaces what a domain gives them. Everyone signs in with ${provider}; Beetle Design stores no passwords and sends no mail.`
        : 'You manage Reviewers and Viewers. Only the Owner gives, changes or removes the Admin role.'}
    </p>
  );
}

interface DialogsProps {
  state: ReturnType<typeof useMemberActions>;
  projects: readonly Project[];
  owner: boolean;
  onDone: Say;
}

/** A member's projects, and the confirmation before a removal. */
function MemberDialogs({ state, projects, owner, onDone }: DialogsProps) {
  return (
    <>
      {state.picking && (
        <ProjectsDialog
          picking={state.picking}
          projects={projects}
          owner={owner}
          onClose={() => state.setPicking(undefined)}
          onDone={onDone}
        />
      )}
      {state.removing && (
        <Remove removing={state.removing} onClose={() => state.setRemoving(undefined)} onDone={onDone} />
      )}
    </>
  );
}

/** The list and its dialogs. `owner`: the viewer of this page is the Owner. */
export function Members({ owner, provider }: { owner: boolean; provider: string }) {
  const members = useMembers().data?.members;
  const rules = useRules().data?.rules;
  const projects = useProjects().data?.projects ?? [];
  const [said, setSaid] = useState('');
  const [inviting, setInviting] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const state = useMemberActions(setSaid);
  return (
    <>
      <div className="ac-bar">
        <button ref={button} type="button" className="btn primary" onClick={() => setInviting(true)}>
          Invite by email
        </button>
      </div>
      <p className="set-note" role="status">
        {said}
      </p>
      {state.problem && (
        <p className="up-problem" role="alert">
          {state.problem}
        </p>
      )}
      <ul className="hp-list" aria-label="Members">
        <li className="ac-row ac-members ac-th" aria-hidden="true">
          <span>Person</span>
          <span>Role</span>
          <span>Projects</span>
          <span>Last seen</span>
        </li>
        {members?.map((member) => (
          <MemberRow key={member.id} member={member} owner={owner} projects={projects} actions={state.actions} />
        ))}
      </ul>
      <Domains
        rules={rules?.filter((r) => r.kind === 'domain') ?? []}
        projects={projects}
        onRemove={state.setRemoving}
      />
      <Help owner={owner} provider={provider} />
      {inviting && (
        <InviteDialog
          projects={projects}
          returnFocus={() => button.current}
          onClose={() => setInviting(false)}
          onDone={setSaid}
        />
      )}
      <MemberDialogs state={state} projects={projects} owner={owner} onDone={setSaid} />
    </>
  );
}
