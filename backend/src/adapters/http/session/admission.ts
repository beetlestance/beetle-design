/* Who a verified ID token lets in (decision 022): the owner by issuer and subject, before the
   allow-list; then, once there is an owner, anyone whose verified email an entry admits, as a
   Viewer. Before there is an owner only the owner's email can sign in, as in D1. */
import type { Role } from '../../../domain/people.js';
import { admits, sameEmail, type ViewerEntryValue } from '../../../domain/viewer-entries.js';
import type { Identity } from './oidc-client.js';

/** Why a sign-in did not finish; the sign-in page explains each one. */
export type SignInProblem = 'busy' | 'unavailable' | 'expired' | 'failed' | 'email_unverified' | 'not_allowed';

export interface AdmissionRules {
  ownerEmail: string;
  /** Whether issuer and subject are the owner's; `eligible` lets the first sign-in claim it. */
  owns(issuer: string, subject: string, eligible: boolean): boolean;
  /** Whether the first sign-in has chosen an owner yet. */
  owned(): boolean;
  entries(): readonly ViewerEntryValue[];
}

export type Admission = { role: Role } | { refused: SignInProblem };

/** Before anyone owns the installation only the owner's email may sign in, and it must be verified. */
const beforeOwner = (email: string | undefined, verified: boolean, ownerEmail: string): SignInProblem =>
  email !== undefined && sameEmail(email, ownerEmail) && !verified ? 'email_unverified' : 'not_allowed';

export function admission(identity: Identity, rules: AdmissionRules): Admission {
  // A missing email_verified counts as false.
  const verified = identity.email_verified === true;
  const email = typeof identity.email === 'string' ? identity.email : undefined;
  if (rules.owns(identity.iss, identity.sub, verified && email === rules.ownerEmail)) return { role: 'owner' };
  if (!rules.owned()) return { refused: beforeOwner(email, verified, rules.ownerEmail) };
  // Said before the list is read, so a refusal tells nobody what the list holds.
  if (!verified || email === undefined) return { refused: 'email_unverified' };
  return admits(rules.entries(), email) ? { role: 'viewer' } : { refused: 'not_allowed' };
}
