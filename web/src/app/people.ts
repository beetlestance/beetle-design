/* Who made a change, as the installation names them (decision 022): every answer with review data
   carries `people`, each actor as a display name and kind. Never an email. */
import type { ReviewFile } from '@beetle-design/contracts';

export type People = NonNullable<ReviewFile['people']>;
export type Person = People[string];

/** The owner, for a change stored before identities with no actor at all. */
const owner: Person = { name: 'Owner', kind: 'owner' };
/** An actor the directory does not name: the installation never leaves one out, so this is a fallback. */
const unknown: Person = { name: 'Former account', kind: 'former' };

export function personOf(people: People | undefined, actor: string | undefined): Person {
  if (actor === undefined) return owner;
  return people && Object.hasOwn(people, actor) ? (people[actor] ?? unknown) : unknown;
}

/** One or two capitals from a name: "Ada Lovelace" → "AL", "Owner" → "O". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word));
  const letters = words.slice(0, 2).map((word) => [...word.replace(/^[^\p{L}\p{N}]+/u, '')][0] ?? '');
  return letters.join('').toLocaleUpperCase() || '?';
}
