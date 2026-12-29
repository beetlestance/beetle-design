/* What the Web Animations API says of the animations of one move, one row for each thing that
   moved: an element, or a view transition name with all of its layers. */
import { effectOf, keyed, viewOf, type Keyed } from './motion-moving.js';
import { partOf, type Names } from './motion-named.js';
import { MOTION_MAX, type MotionPart } from './motion-protocol.js';
import { easingValue, timeValue, type Tokens } from './motion-values.js';
import { anchorKey } from './protocol.js';

export const endOf = (animation: Animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0);

/** Whether an animation is of the page's view transition, which ends with it. */
export const ofPage = (animation: Animation) => effectOf(animation)?.pseudoElement?.startsWith('::view-') === true;

/** The names on the page before a move and on the one after. */
export interface Sides {
  before: Names;
  after: Names;
}

/** The row of a view transition's layers that nothing lists: they go along with what is played. */
export const ALONG = '';

type Head = Pick<MotionPart, 'kind' | 'part' | 'name'>;

/** A row being gathered: all that is played with it, and those of them that change something. */
interface Row {
  head: Head;
  all: Animation[];
  moving: { animation: Animation; keyed: Keyed }[];
}

const ROOT: Head = { kind: 'page', part: null, name: '' };

/** A name's row: its part on the page after, or, where only the page before has it, leaving. */
function headOfName(name: string, { before, after }: Sides, layers: Set<string>): Head {
  if (name === 'root') return ROOT;
  const known = before.has(name) || after.has(name);
  const gone = known ? !after.has(name) : !layers.has(`new ${name}`);
  const part = (gone ? before : after).get(name) ?? null;
  return { kind: gone ? 'leaving' : 'part', part, name };
}

/** The browser's own cross-fade of a part that stands on both sides changes nothing to see. */
function crossFade(animation: Animation, sides: Sides, layers: Set<string>): boolean {
  const view = viewOf(animation);
  if (!view || view.name === 'root') return false;
  if (!(animation instanceof CSSAnimation) || !animation.animationName.startsWith('-ua-view-transition-fade'))
    return false;
  const on = (names: Names, side: string) => names.has(view.name) || layers.has(`${side} ${view.name}`);
  return on(sides.before, 'old') && on(sides.after, 'new');
}

function rowOf(animation: Animation, screenPath: string, sides: Sides, layers: Set<string>) {
  const view = viewOf(animation);
  if (view) {
    const id = view.name === 'root' ? 'page' : `view ${view.name}`;
    return { id, head: () => headOfName(view.name, sides, layers) };
  }
  const effect = effectOf(animation);
  const part = effect?.target && !effect.pseudoElement?.startsWith('::view-') && partOf(effect.target, screenPath);
  if (!part) return undefined;
  return { id: `${anchorKey(part)} ${part.copy}`, head: (): Head => ({ kind: 'part', part, name: '' }) };
}

/** Every finite animation by its row; an endless one, such as a spinner, is not a move. */
function gathered(animations: Animation[], screenPath: string, sides: Sides): Map<string, Row> {
  const layers = new Set(animations.map(viewOf).map((v) => v && `${v.layer} ${v.name}`)) as Set<string>;
  const rows = new Map<string, Row>();
  for (const animation of animations) {
    const at = rowOf(animation, screenPath, sides, layers);
    if (!at || !Number.isFinite(endOf(animation))) continue;
    const row = rows.get(at.id) ?? { head: at.head(), all: [], moving: [] };
    rows.set(at.id, row);
    row.all.push(animation);
    const facts = crossFade(animation, sides, layers) ? undefined : keyed(animation);
    if (facts && facts.properties.length > 0) row.moving.push({ animation, keyed: facts });
  }
  return rows;
}

/** The variables the styles of a row name where they say how it moves. */
export type Written = (row: Head) => ReadonlySet<string>;

/** The values are those of the longest animation that changes something. */
function factsOf(id: string, { head, moving }: Row, tokens: Tokens, written: Written): MotionPart {
  const longest = moving.reduce((a, b) => (endOf(b.animation) > endOf(a.animation) ? b : a));
  const timing = longest.animation.effect?.getTiming();
  const duration = Number(timing?.duration) || 0;
  const delay = Math.max(0, Number(timing?.delay) || 0);
  const named = written(head);
  const properties = [...new Set(moving.flatMap((m) => m.keyed.properties))];
  return {
    id,
    ...head,
    property: properties.join(', ').slice(0, 200),
    change: properties.length === 1 ? longest.keyed.change : '',
    duration,
    delay,
    values: {
      duration: timeValue(duration, tokens, named),
      delay: timeValue(delay, tokens, named),
      easing: easingValue(longest.keyed.easing, tokens, named),
    },
  };
}

export interface Moved {
  parts: MotionPart[];
  /** By a part's id, what is played for it; under `ALONG`, the layers of a view transition that
      have no row. */
  rows: Map<string, Animation[]>;
}

export function movedIn(
  animations: Iterable<Animation>,
  screenPath: string,
  sides: Sides,
  said: { tokens: Tokens; written: Written },
): Moved {
  const parts: MotionPart[] = [];
  const rows = new Map<string, Animation[]>();
  const along: Animation[] = [];
  for (const [id, row] of gathered([...animations], screenPath, sides)) {
    if (row.moving.length === 0 || parts.length === MOTION_MAX) along.push(...row.all.filter(ofPage));
    else {
      rows.set(id, row.all);
      parts.push(factsOf(id, row, said.tokens, said.written));
    }
  }
  if (along.length > 0) rows.set(ALONG, along);
  return { parts, rows };
}
