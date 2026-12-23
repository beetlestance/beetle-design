/* Who a verified ID token lets in (decisions 019 and 022): the owner by issuer and subject; before
   there is an owner only the owner's email, which claims the installation; then anyone whose
   verified email a rule admits, or who holds a role of their own, and is not blocked. The person,
   their session and the audit row are written in the transaction that checks, so access removed
   while a sign-in finishes leaves no session. A refusal stores only its audit row. */
import { accessIndex, standingOf, type AccessState, type User } from '../domain/access.js';
import { normaliseEmail, sameEmail } from '../domain/access-entries.js';
import type { AuditEvent } from '../domain/audit.js';
import type { Change } from '../ports/access.js';
import type { NewSession } from '../ports/sessions.js';
import type { AccessDeps } from './access-deps.js';

/** Why a sign-in did not finish; the sign-in page explains each one. */
export type SignInProblem = 'busy' | 'unavailable' | 'expired' | 'failed' | 'email_unverified' | 'not_allowed';

export interface SignInAttempt {
  actor: string;
  issuer: string;
  subject: string;
  name: string | undefined;
  email: string | undefined;
  /** A missing `email_verified` counts as false. */
  verified: boolean;
  session: NewSession;
}

export interface SignInRules {
  ownerEmail: string;
  /** A keyed hash of a refused email, to count repeats without keeping it. */
  emailHash(email: string): string;
}

export type SignInOutcome = { refused: SignInProblem } | { refused?: never };

const refusalDetail = {
  not_allowed: 'No rule admits the email',
  blocked: 'Removed; blocked until allowed again',
  email_unverified: 'The provider reports the email as unverified',
};

function refusal(
  deps: AccessDeps,
  rules: SignInRules,
  attempt: SignInAttempt,
  why: keyof typeof refusalDetail,
): Change<SignInOutcome> {
  const email = attempt.email && normaliseEmail(attempt.email);
  const problem = why === 'blocked' ? 'not_allowed' : why;
  const audit: AuditEvent = {
    id: deps.newId(),
    at: deps.now().toISOString(),
    kind: 'sign-in',
    action: 'refused',
    actor: null,
    target: null,
    project: null,
    address: attempt.session.address,
    outcome: 'refused',
    detail: refusalDetail[why],
    repeatKey: `${why}|${email ? rules.emailHash(email) : attempt.session.address}`,
    count: 1,
  };
  return { writes: [{ audit }], result: { refused: problem } };
}

function admit(deps: AccessDeps, attempt: SignInAttempt, user: User): Change<SignInOutcome> {
  const at = deps.now().toISOString();
  const audit: AuditEvent = {
    id: deps.newId(),
    at,
    kind: 'sign-in',
    action: 'signed_in',
    actor: user.actor,
    target: null,
    project: null,
    address: attempt.session.address,
    outcome: 'ok',
    detail: attempt.session.browser,
    repeatKey: null,
    count: 1,
  };
  return {
    writes: [{ putUser: { ...user, signedInAt: at } }, { addSession: attempt.session }, { audit }],
    result: {},
  };
}

/** The person as this sign-in describes them; a claim left out keeps its value. */
function described(deps: AccessDeps, state: AccessState, attempt: SignInAttempt): User {
  const stored = state.users.find((user) => user.actor === attempt.actor);
  const fresh: User = {
    actor: attempt.actor,
    issuer: attempt.issuer,
    subject: attempt.subject,
    name: null,
    email: null,
    role: null,
    own: false,
    blocked: false,
    createdAt: deps.now().toISOString(),
    signedInAt: null,
  };
  const user = stored ?? fresh;
  return { ...user, name: attempt.name ?? user.name, email: attempt.email ?? user.email };
}

/** Before anyone owns the installation only the owner's email may sign in, and it must be verified. */
function claimPlan(deps: AccessDeps, rules: SignInRules, attempt: SignInAttempt, user: User) {
  const owners = attempt.email !== undefined && sameEmail(attempt.email, rules.ownerEmail);
  if (owners && attempt.verified) return admit(deps, attempt, { ...user, role: 'owner', blocked: false });
  return refusal(deps, rules, attempt, owners ? 'email_unverified' : 'not_allowed');
}

function plan(deps: AccessDeps, rules: SignInRules, state: AccessState, attempt: SignInAttempt): Change<SignInOutcome> {
  const user = described(deps, state, attempt);
  if (!state.users.some((other) => other.role === 'owner')) return claimPlan(deps, rules, attempt, user);
  if (user.role === 'owner') return admit(deps, attempt, user);
  // Said before the rules are read, so a refusal tells nobody what they hold.
  if (!attempt.verified || !attempt.email) return refusal(deps, rules, attempt, 'email_unverified');
  if (user.blocked) return refusal(deps, rules, attempt, 'blocked');
  return standingOf(accessIndex(state), user)
    ? admit(deps, attempt, user)
    : refusal(deps, rules, attempt, 'not_allowed');
}

export const signIn = (deps: AccessDeps, rules: SignInRules, attempt: SignInAttempt): Promise<SignInOutcome> =>
  deps.access.change(deps.now().toISOString(), (state) => plan(deps, rules, state, attempt));
