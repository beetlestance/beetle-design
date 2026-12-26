/* Who made each change in a review (decision 022). Actors are stored as identities: `user:<id>` for
   a signed-in account, `local` for a local installation's session, `token:<id>` for a token, `service:<id>` for a service account, and
   `admin` from before identities, read as the installation's owner. A review answer carries the
   people it names as display names only: never an email or anything else about an account. */
import { serviceActor } from './machines.js';
import type { ReviewFile } from './review.js';

export type PersonKind = 'owner' | 'member' | 'local' | 'agent' | 'former';

export interface Person {
  name: string;
  kind: PersonKind;
}

/** The provider accounts that have signed in: each actor's display name, and which one is the
    owner. Names stay after a person is removed. */
export interface Directory {
  owner: string | undefined;
  names: ReadonlyMap<string, string | null>;
  /** Tokens by actor. */
  tokens: ReadonlyMap<string, TokenName>;
  /** Service account names by actor. */
  machines: ReadonlyMap<string, string>;
}

export const directoryOf = (
  users: readonly { actor: string; name: string | null; role: string | null }[],
  tokens: readonly TokenName[] = [],
  machines: readonly { id: string; name: string }[] = [],
): Directory => ({
  owner: users.find((user) => user.role === 'owner')?.actor,
  names: new Map(users.map((user) => [user.actor, user.name])),
  tokens: new Map(tokens.map((token) => [`token:${token.id}`, token])),
  machines: new Map(machines.map((machine) => [serviceActor(machine.id), machine.name])),
});

/** A token's name and whose it is (null: the Owner's). */
interface TokenName {
  id: string;
  name: string;
  owner: string | null;
}

/** The token ids among these actors: the names a directory needs. */
export const tokenIdsIn = (actors: Iterable<string | null>): string[] =>
  [...new Set(actors)].flatMap((actor) => (actor?.startsWith('token:') ? [actor.slice('token:'.length)] : []));

export type People = Record<string, Person>;

/** The actor a local installation's browser session writes as. */
export const localActor = 'local';
/** The actor stored before identities: the installation's owner. */
export const legacyOwner = 'admin';

const ownerName = 'Owner';

/** One actor as people see it. An account nobody here knows reads "Former account". */
// eslint-disable-next-line complexity -- one line per kind of actor
export function personOf(actor: string, directory: Directory): Person {
  if (actor === legacyOwner || actor === directory.owner) {
    const name = directory.owner === undefined ? undefined : directory.names.get(directory.owner);
    return { name: name ?? ownerName, kind: 'owner' };
  }
  if (actor === localActor) return { name: ownerName, kind: 'local' };
  if (actor === 'token:push') return { name: 'Agent (push token)', kind: 'agent' };
  if (actor.startsWith('token:')) return tokenPerson(actor, directory);
  if (actor.startsWith('service:')) return servicePerson(actor, directory);
  if (directory.names.has(actor)) return { name: directory.names.get(actor) ?? 'Member', kind: 'member' };
  return { name: 'Former account', kind: 'former' };
}

/** "Release bot (service account)", also once the account is deleted. */
function servicePerson(actor: string, directory: Directory): Person {
  const name = directory.machines.get(actor);
  return { name: name === undefined ? 'Service account' : `${name} (service account)`, kind: 'agent' };
}

/** "CI upload · Maya R.": the token and the person it acts as, at most 120 characters. */
function tokenPerson(actor: string, directory: Directory): Person {
  const token = directory.tokens.get(actor);
  if (!token) return { name: 'Agent', kind: 'agent' };
  const owner = token.owner ?? directory.owner;
  const person = owner === undefined ? ownerName : personOf(owner, directory).name;
  return { name: [...`${token.name} · ${person}`].slice(0, nameLimit).join(''), kind: 'agent' };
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
      add(comment.reopenedBy);
      add(comment.resolvedBy);
      for (const step of comment.history ?? []) add(step.by);
    }
  }
  return actors;
}

/** The people directory for a set of actors, keys sorted so the same review gives the same bytes. */
export function peopleOf(actors: Iterable<string>, directory: Directory): People {
  const people: People = {};
  for (const actor of [...new Set(actors)].sort()) people[actor] = personOf(actor, directory);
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
