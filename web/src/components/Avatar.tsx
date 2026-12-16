import type { Person } from '../app/people.js';
import { initials } from '../app/people.js';

/** A person's mark: initials on a neutral disc (decision 012: no hue), or the agent's prompt mark.
    Decorative: the name always stands beside it. */
export function Avatar({ person, size }: { person: Pick<Person, 'name' | 'kind'>; size?: 'sm' | 'xs' }) {
  const agent = person.kind === 'agent';
  return (
    <span className={`avatar${size ? ` is-${size}` : ''}${agent ? ' is-agent' : ''}`} aria-hidden="true">
      {agent ? '›_' : initials(person.name)}
    </span>
  );
}

/** The avatar and the name, as a comment's meta line starts. */
export function Who({ person }: { person: Person }) {
  return (
    <span className="who">
      <Avatar person={person} size="xs" />
      {person.name}
    </span>
  );
}
