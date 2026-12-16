/* Who made each change in a review (decision 022). Actors are stored as identities: `user:<id>` for
   a signed-in account, `local` for a local installation's session, `token:<name>` for a token, and
   `admin` from before identities, read as the installation's owner. A review answer carries the
   people it names as display names only: never an email or anything else about an account. */
import type { ReviewFile } from './review.js';

export type PersonKind = 'owner' | 'local' | 'agent' | 'former';

/** What a browser session may do (decision 022). Access checks name roles, never "the owner". */
export type Role = 'owner' | 'viewer';

export interface Person {
  name: string;
  kind: PersonKind;
}

/** The installation's owner, when a provider account owns it: its actor id and display name. */
export interface OwnerRef {
  actor: string;
  name: string | null;
}

export type People = Record<string, Person>;

/** The actor a local installation's browser session writes as. */
export const localActor = 'local';
/** The actor stored before identities: the installation's owner. */
export const legacyOwner = 'admin';

const ownerName = 'Owner';

/** One actor as people see it. An account that is not the owner reads "Former account". */
export function personOf(actor: string, owner: OwnerRef | undefined): Person {
  if (actor === legacyOwner || actor === owner?.actor) return { name: owner?.name ?? ownerName, kind: 'owner' };
  if (actor === localActor) return { name: ownerName, kind: 'local' };
  if (actor === 'token:push') return { name: 'Agent (push token)', kind: 'agent' };
  if (actor.startsWith('token:')) return { name: 'Agent', kind: 'agent' };
  return { name: 'Former account', kind: 'former' };
}

/** Every actor a review names: comment authors, fixes, resolutions and decisions. */
export function actorsOf(file: ReviewFile): Set<string> {
  const actors = new Set<string>();
  const add = (actor: string | undefined) => actor !== undefined && actors.add(actor);
  for (const entry of Object.values(file.cases)) {
    add(entry.decidedBy);
    for (const comment of entry.comments) {
      add(comment.by);
      add(comment.resolution?.by);
      add(comment.resolvedBy);
    }
  }
  return actors;
}

/** The people directory for a set of actors, keys sorted so the same review gives the same bytes. */
export function peopleOf(actors: Iterable<string>, owner: OwnerRef | undefined): People {
  const people: People = {};
  for (const actor of [...new Set(actors)].sort()) people[actor] = personOf(actor, owner);
  return people;
}

const nameLimit = 120;
// eslint-disable-next-line no-control-regex -- control characters are what it matches
const unsafe = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g;

/** A display name as stored: control and bidirectional-override characters removed, spaces
    folded, trimmed, at most 120 characters (by code point); undefined when nothing is left. */
export function cleanName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(unsafe, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  return [...text].slice(0, nameLimit).join('').trim();
}

/** The claims a name is read from, as the provider sends them (unchecked). */
export interface NameClaims {
  name?: unknown;
  given_name?: unknown;
  family_name?: unknown;
  preferred_username?: unknown;
  email?: unknown;
}

/** The owner's display name from the provider's claims: `name`, else given and family name,
    else `preferred_username`, else the email's local part. */
export function displayName(claims: NameClaims): string | undefined {
  const joined = [cleanName(claims.given_name), cleanName(claims.family_name)].filter(Boolean).join(' ');
  const email = typeof claims.email === 'string' ? claims.email.split('@')[0] : undefined;
  return cleanName(claims.name) ?? cleanName(joined) ?? cleanName(claims.preferred_username) ?? cleanName(email);
}

/** An email as stored: at most 254 characters, one `@`, no spaces or control characters. */
export function cleanEmail(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 254) return undefined;
  // eslint-disable-next-line no-control-regex -- an email has no control characters
  return /^[^\s@\u0000-\u001f\u007f]+@[^\s@\u0000-\u001f\u007f]+$/.test(value) ? value : undefined;
}
