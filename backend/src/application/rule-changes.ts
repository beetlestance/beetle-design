/* Adding and removing access rules (decision 022, stage 3): an invite is an exact email with a
   role; a domain admits every verified email at it. Removing a rule ends, in the same
   transaction, the sessions of those nothing admits any more. No mail is sent. */
import {
  everyProject,
  rulesFor,
  standingOf,
  type AccessState,
  type Rule,
  type RuleRole,
  type User,
} from '../domain/access.js';
import { entryLabel, maxAccessRules, parseEntry, sameEmail } from '../domain/access-entries.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change, Write } from '../ports/access.js';
import {
  auditOf,
  browsers,
  describeGrants,
  projectNames,
  type AccessDeps,
  type Editor,
  type Names,
} from './access-deps.js';

export interface NewRule {
  entry: string;
  role: RuleRole;
  /** Chosen projects; every project when left out. */
  projects?: string[];
}

const reasons = {
  format: 'That is not an email or @domain.',
  wildcard: 'Wildcards are not allowed. Add each domain on its own, for example @eu.example.com.',
  owner: 'That is the owner’s email. The owner already has full access.',
};

const invalid = (reason: keyof typeof reasons) => ({
  ok: false as const,
  failure: { status: 400, error: 'invalid_access_rule', message: reasons[reason], reason },
});

const refused = <T>(result: T): Change<T> => ({ writes: [], result });

interface AddInput {
  editor: Editor;
  rule: Rule;
  projects: string[] | undefined;
  names: Names;
  ownerEmails: (string | null | undefined)[];
}

/** People who had the email and were removed or blocked: inviting them again clears that. */
function returning(state: AccessState, rule: Rule): User[] | 'member' {
  if (rule.kind !== 'email') return [];
  const same = state.users.filter((user) => sameEmail(user.email, rule.value));
  return same.some((user) => standingOf(state, user)) ? 'member' : same;
}

function addPlan(deps: AccessDeps, state: AccessState, input: AddInput): Change<Outcome<Rule>> {
  const { editor, rule, projects, names } = input;
  if (rule.kind === 'email' && input.ownerEmails.some((email) => sameEmail(email, rule.value)))
    return refused(invalid('owner'));
  if (state.rules.some((other) => other.kind === rule.kind && other.value === rule.value))
    return refused(fail(409, 'access_rule_exists', 'That is already allowed.'));
  if (state.rules.length >= maxAccessRules)
    return refused(fail(409, 'access_rules_full', `An installation keeps at most ${maxAccessRules} rules.`));
  const again = returning(state, rule);
  if (again === 'member')
    return refused(fail(409, 'already_member', 'They are a member already; change their role in Members.'));
  const grants = projects
    ? projects.map((project) => ({ project, role: rule.role }))
    : [{ project: everyProject, role: rule.role }];
  const label = entryLabel(rule);
  const event = auditOf(deps, editor, {
    action: rule.kind === 'email' ? 'invited' : 'rule_added',
    target: label,
    project: projects?.length === 1 ? projects[0] : null,
    detail: `${label}: ${describeGrants(grants, names)}`,
  });
  const writes: Write[] = [
    { addRule: rule },
    { setGrants: { holder: rule.id, grants } },
    ...again.map((user): Write => ({ putUser: { ...user, blocked: false, own: false } })),
    { audit: event },
  ];
  return { writes, result: { ok: true, value: rule } };
}

export async function addRule(
  deps: AccessDeps,
  editor: Editor,
  request: NewRule,
  ownerEmail: string | undefined,
): Promise<Outcome<Rule>> {
  const parsed = parseEntry(request.entry);
  if (!parsed.ok) return invalid(parsed.reason);
  const names = await projectNames(deps);
  const projects = request.projects && [...new Set(request.projects)];
  if (projects?.some((project) => !names.has(project))) return fail(404, 'project_not_found', 'No such project.');
  const createdAt = deps.now().toISOString();
  const rule: Rule = {
    id: deps.newId(),
    kind: parsed.kind,
    value: parsed.value,
    role: request.role,
    createdAt,
    createdBy: editor.actor,
  };
  const owner = await deps.access.owner();
  const input = { editor, rule, projects, names, ownerEmails: [owner?.email, ownerEmail] };
  return deps.access.change(createdAt, (state) => addPlan(deps, state, input));
}

/** The people the rule admits who nothing else admits. */
export function losing(state: AccessState, rule: Rule): User[] {
  const without = { ...state, rules: state.rules.filter((other) => other.id !== rule.id) };
  return state.users.filter(
    (user) => !user.own && rulesFor([rule], user.email).length > 0 && !standingOf(without, user),
  );
}

export function removeRule(deps: AccessDeps, editor: Editor, id: string) {
  return deps.access.change<Outcome<{ sessionsEnded: number }>>(deps.now().toISOString(), (state) => {
    const rule = state.rules.find((found) => found.id === id);
    if (!rule) return refused(fail(404, 'access_rule_not_found', 'No such rule; it may be removed already.'));
    const lost = losing(state, rule);
    const ended = lost.reduce((sum, user) => sum + (state.sessions[user.actor] ?? 0), 0);
    const label = entryLabel(rule);
    const writes: Write[] = [
      { dropRule: rule.id },
      { endSessions: lost.map((user) => user.actor) },
      { audit: auditOf(deps, editor, { action: 'rule_removed', target: label, detail: label }) },
    ];
    if (ended > 0)
      writes.push({
        audit: auditOf(deps, editor, {
          kind: 'sign-in',
          action: 'session_ended',
          target: label,
          detail: `${label} removed: ${browsers(ended)} signed out`,
        }),
      });
    return { writes, result: { ok: true, value: { sessionsEnded: ended } } };
  });
}
