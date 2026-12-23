/* Adding and removing access rules (decision 022, stage 3): an invite is an exact email with a
   role; a domain admits every verified email at it. Removing a rule ends, in the same
   transaction, the sessions of those nothing admits any more. No mail is sent. */
import {
  accessIndex,
  everyProject,
  heldUnder,
  standingOf,
  type AccessIndex,
  type AccessState,
  type Rule,
  type RuleRole,
  type User,
} from '../domain/access.js';
import { entryLabel, maxAccessRules, parseEntry, sameEmail } from '../domain/access-entries.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change, Write } from '../ports/access.js';
import { auditOf, browsers, describeGrants, namesOf, revocation, type AccessDeps, type Editor } from './access-deps.js';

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
  ownerEmails: (string | null | undefined)[];
}

/** People who had the email and were removed or blocked: inviting them again clears that. */
function returning(state: AccessState, rule: Rule): User[] | 'member' {
  if (rule.kind !== 'email') return [];
  const index = accessIndex(state);
  const same = state.users.filter((user) => index.emailOf(user.email) === rule.value);
  return same.some((user) => standingOf(index, user)) ? 'member' : same;
}

/** Why this rule cannot be added to the installation as it is. */
function addRefusal(state: AccessState, { rule, projects, ownerEmails }: AddInput) {
  const names = namesOf(state.projects);
  if (projects?.some((project) => !names.has(project))) return fail(404, 'project_not_found', 'No such project.');
  if (rule.kind === 'email' && ownerEmails.some((email) => sameEmail(email, rule.value))) return invalid('owner');
  if (state.rules.some((other) => other.kind === rule.kind && other.value === rule.value))
    return fail(409, 'access_rule_exists', 'That is already allowed.');
  return state.rules.length >= maxAccessRules
    ? fail(409, 'access_rules_full', `An installation keeps at most ${maxAccessRules} rules.`)
    : undefined;
}

function addPlan(deps: AccessDeps, state: AccessState, input: AddInput): Change<Outcome<Rule>> {
  const { editor, rule, projects } = input;
  const no = addRefusal(state, input);
  if (no) return refused(no);
  const names = namesOf(state.projects);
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
    ...again.flatMap((user): Write[] => [
      { putUser: { ...user, blocked: false, own: false } },
      { setGrants: { holder: user.actor, grants: [] } },
    ]),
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
  const projects = request.projects && [...new Set(request.projects)];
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
  const input = { editor, rule, projects, ownerEmails: [owner?.email, ownerEmail] };
  return deps.access.change(createdAt, (state) => addPlan(deps, state, input));
}

export interface RuleReach {
  /** The people the rule admits now. */
  admitted: number;
  /** Those of them nothing else would admit. */
  losing: User[];
}

/** Whether the person would still be admitted without the rule that speaks for them: by their own
    per-project roles, or by the domain rule an exact one replaced. */
function keptWithout(index: AccessIndex, user: User, rule: Rule): boolean {
  const next = rule.kind === 'email' ? index.domainRule(user.email) : undefined;
  return next !== undefined || heldUnder(index, user, undefined).length > 0;
}

/** What each rule reaches, in one pass over the people. */
export function reachOfRules(state: AccessState, index: AccessIndex): (rule: Rule) => RuleReach {
  const found = new Map<string, RuleReach>();
  const reach = (rule: Rule) => {
    const known = found.get(rule.id) ?? { admitted: 0, losing: [] };
    found.set(rule.id, known);
    return known;
  };
  for (const user of state.users) {
    if (user.own || user.role) continue;
    const rule = index.ruleFor(user.email);
    if (!rule) continue;
    if (!user.blocked) reach(rule).admitted += 1;
    if (!keptWithout(index, user, rule)) reach(rule).losing.push(user);
  }
  return reach;
}

export function removeRule(deps: AccessDeps, editor: Editor, id: string) {
  return deps.access.change<Outcome<{ sessionsEnded: number }>>(deps.now().toISOString(), (state) => {
    const rule = state.rules.find((found) => found.id === id);
    if (!rule) return refused(fail(404, 'access_rule_not_found', 'No such rule; it may be removed already.'));
    const lost = reachOfRules(state, accessIndex(state))(rule).losing;
    const ended = lost.reduce((sum, user) => sum + (state.sessions[user.actor] ?? 0), 0);
    const label = entryLabel(rule);
    const writes: Write[] = [
      { dropRule: rule.id },
      { endSessions: lost.map((user) => user.actor) },
      { audit: auditOf(deps, editor, { action: 'rule_removed', target: label, detail: label }) },
      ...revocation(deps, { state, editor, owners: lost.map((user) => user.actor), label: `${label} removed` }),
    ];
    if (ended > 0)
      writes.push({
        audit: auditOf(deps, editor, {
          action: 'session_ended',
          target: label,
          detail: `${label} removed: ${browsers(ended)} signed out`,
        }),
      });
    return { writes, result: { ok: true, value: { sessionsEnded: ended } } };
  });
}
