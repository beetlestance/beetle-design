/* Who a verified ID token lets in (decisions 019 and 022): the owner by issuer and subject; before
   there is an owner only the owner's verified email, which claims the installation; then everyone
   the provider lets through who is not blocked. A first sign-in adds the person with no access. An
   unverified email is kept but never matched to anyone. The person, their session and the audit
   rows are written in the transaction that checks, so a block while a sign-in finishes leaves no
   session. A refusal stores only its audit row. */
import type { AccessState, User } from '../domain/access.js';
import { normaliseEmail, sameEmail } from '../domain/access-entries.js';
import type { AuditEvent } from '../domain/audit.js';
import type { Change, Write } from '../ports/access.js';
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
  not_allowed: 'No owner yet, and this is not the owner’s email',
  blocked: 'Blocked until allowed again',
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

function admit(deps: AccessDeps, attempt: SignInAttempt, user: User, first: boolean): Change<SignInOutcome> {
  const at = deps.now().toISOString();
  const row = (action: 'signed_in' | 'joined', detail: string | null): Write => ({
    audit: {
      id: deps.newId(),
      at,
      kind: 'sign-in',
      action,
      actor: user.actor,
      target: null,
      project: null,
      address: attempt.session.address,
      outcome: 'ok',
      detail,
      repeatKey: null,
      count: 1,
    },
  });
  const joined = first ? [row('joined', user.role === 'owner' ? null : 'No access yet')] : [];
  return {
    writes: [
      { putUser: { ...user, signedInAt: at } },
      { addSession: attempt.session },
      row('signed_in', attempt.session.browser),
      ...joined,
    ],
    result: {},
  };
}

/** The person as this sign-in describes them; a claim left out keeps its value. */
function described(deps: AccessDeps, stored: User | undefined, attempt: SignInAttempt): User {
  const fresh: User = {
    actor: attempt.actor,
    issuer: attempt.issuer,
    subject: attempt.subject,
    name: null,
    email: null,
    verified: false,
    role: null,
    blocked: false,
    createdAt: deps.now().toISOString(),
    signedInAt: null,
  };
  const user = stored ?? fresh;
  return {
    ...user,
    name: attempt.name ?? user.name,
    email: attempt.email ?? user.email,
    verified: attempt.email === undefined ? user.verified && attempt.verified : attempt.verified,
  };
}

function plan(deps: AccessDeps, rules: SignInRules, state: AccessState, attempt: SignInAttempt): Change<SignInOutcome> {
  const stored = state.users.find((other) => other.actor === attempt.actor);
  const user = described(deps, stored, attempt);
  const first = stored === undefined;
  // Before anyone owns the installation only the owner's email may sign in, and it must be verified.
  if (!state.users.some((other) => other.role === 'owner')) {
    const owners = attempt.email !== undefined && sameEmail(attempt.email, rules.ownerEmail);
    if (owners && attempt.verified) return admit(deps, attempt, { ...user, role: 'owner', blocked: false }, first);
    return refusal(deps, rules, attempt, owners ? 'email_unverified' : 'not_allowed');
  }
  if (user.blocked) return refusal(deps, rules, attempt, 'blocked');
  return admit(deps, attempt, user, first);
}

export const signIn = (deps: AccessDeps, rules: SignInRules, attempt: SignInAttempt): Promise<SignInOutcome> =>
  deps.access.change(deps.now().toISOString(), (state) => plan(deps, rules, state, attempt));
