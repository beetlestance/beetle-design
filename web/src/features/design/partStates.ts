/* The states that approving a component or page is asked to take along: those of screens that draw it,
   whose approval waits because something else changed there too (`mixedChanges`). Pure. */
import type { DesignPartRef, DesignPartStand, DesignReviewResponse } from '@beetle-design/contracts';
import type { Settles } from '../../components/ApproveDialog.js';
import { titleOf } from './model.js';
import { alsoWaiting, partKey, partsSaid, settledByApproving, standsOf } from './partStands.js';
import { isUnfixed } from './places.js';

type Mixed = DesignReviewResponse['mixedChanges'][number];

/** In words, what changed beside the parts. */
const BESIDE: Record<Mixed['beside'][number], string> = {
  styles: 'shared styles',
  markup: 'a screen itself',
  pieces: 'a private piece',
  removed: 'a component that is gone',
  content: 'content',
  design: 'themes or sizes',
  states: 'the list of states',
};

const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** The states of screens that draw any of these parts and wait for an approval of their own. One with
    a comment not yet fixed is left to its screen. */
export function drawnWith(review: DesignReviewResponse | undefined, parts: readonly DesignPartRef[]): Mixed[] {
  if (!review) return [];
  const asked = new Set(parts.map(partKey));
  const open = new Set(
    review.comments
      .filter((c) => c.component === undefined && c.style === undefined && isUnfixed(c))
      .map((c) => `${c.screen}/${c.state}`),
  );
  return review.mixedChanges
    .filter((m) => m.by.some((ref) => asked.has(partKey(ref))))
    .map((m) => ({ ...m, states: m.states.filter((state) => !open.has(`${m.screen}/${state}`)) }))
    .filter((m) => m.states.length > 0);
}

/** What else changed on them: parts not approved, then the rest. */
function besideSaid(review: DesignReviewResponse, mixed: readonly Mixed[], parts: readonly DesignPartRef[]): string {
  const asked = new Set(parts.map(partKey));
  const others = new Map(mixed.flatMap((m) => m.by).map((ref) => [partKey(ref), ref]));
  const waiting = standsOf(review, [...others.values()]).filter(
    (s) => s.status !== 'approved' && !asked.has(partKey(s)),
  );
  const kinds = new Set(mixed.flatMap((m) => m.beside));
  const rest = (Object.keys(BESIDE) as Mixed['beside'][number][]).filter((kind) => kinds.has(kind));
  return listed([...(waiting.length > 0 ? [partsSaid(waiting)] : []), ...rest.map((kind) => BESIDE[kind])]);
}

/** What approving these would do to states, asked about first; undefined when nothing. */
export function settlesOf(
  review: DesignReviewResponse | undefined,
  stands: readonly DesignPartStand[],
  { name, approved }: { name: string | undefined; approved: boolean },
): Settles | undefined {
  const [first] = stands;
  if (!review || !first) return undefined;
  const alone = settledByApproving(review, stands);
  const mixed = drawnWith(review, stands);
  const count = mixed.reduce((sum, m) => sum + m.states.length, 0);
  if (alone + count === 0) return undefined;
  return {
    title: name ?? titleOf(first.name),
    count: alone,
    also: alsoWaiting(review, stands),
    mixed: count > 0 ? { count, beside: besideSaid(review, mixed, stands) } : undefined,
    approved,
  };
}
