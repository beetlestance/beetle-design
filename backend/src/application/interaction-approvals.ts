/* Where each approved interaction stands at a version (docs/system/designs.md#approving-interactions).
   An approval keeps what the interaction did, so it is held against the shown version alone: no
   older one is read. */
import { createHash } from 'node:crypto';
import type { DesignInteractionApproval, DesignInteractionStand } from '@beetle-design/contracts';
import type { Files } from '../domain/handoff-parts.js';
import { interactionsDone } from '../domain/interaction-looks.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';

/* By name, a hash of what each interaction does; a version's files never change. */
const known = boundedCache<string, ReadonlyMap<string, string>>(
  megabytes(4),
  (made, key) => entryBytes(key) + 250 * made.size,
);

export function doesAt(key: string, flat: Files): ReadonlyMap<string, string> {
  const found = known.get(key);
  if (found) return found;
  const made = new Map(
    [...interactionsDone(flat)].map(([name, { does }]) => [
      name,
      createHash('sha256').update(does).digest('hex').slice(0, 32),
    ]),
  );
  known.set(key, made);
  return made;
}

/** `screen.press`, which stays when an interaction comes to lead to another screen. */
const clickOf = (name: string) => name.slice(0, name.lastIndexOf('.'));

const stand = (name: string, approval: DesignInteractionApproval, changed: boolean): DesignInteractionStand => {
  const { version, decidedAt, decidedBy } = approval;
  return { name, approval: { version, decidedAt, decidedBy }, ...(changed && { changed }) };
};

/** The approvals as the version has them: held, changed, or, where a click now leads to another
    screen, changed on the interaction it became. */
export function interactionStands(
  made: ReadonlyMap<string, string>,
  approvals: readonly DesignInteractionApproval[],
): DesignInteractionStand[] {
  const out = new Map<string, DesignInteractionStand>();
  const gone = new Map<string, DesignInteractionApproval>();
  for (const approval of approvals) {
    const does = made.get(approval.name);
    if (does !== undefined) out.set(approval.name, stand(approval.name, approval, does !== approval.does));
    else {
      const click = clickOf(approval.name);
      if ((gone.get(click)?.decidedAt ?? '') < approval.decidedAt) gone.set(click, approval);
    }
  }
  for (const name of gone.size > 0 ? made.keys() : []) {
    const approval = gone.get(clickOf(name));
    if (approval && !out.has(name)) out.set(name, stand(name, approval, true));
  }
  return [...out.values()];
}
