/* Which of the values on a page breaks it: the fields are tried fewer at a time until one is left,
   the nearest to the broken element first, and then its size is halved until the longest that fits
   is known. */
import type { Anchor } from '../../../../frame/protocol.js';
import { nearness } from './near.js';
import type { Use } from './rounds.js';
import type { ScreenContent } from './screen.js';
import { valuesOf } from './values.js';

/** Whether the page with only these values on it has the problem. */
export type Shows = (uses: readonly Use[]) => Promise<boolean>;

export interface Blame {
  /** The use the finding is about. */
  use: Use;
  /** All that the page needs to show it. */
  uses: Use[];
  together: boolean;
  translated: boolean;
}

export interface Broken {
  anchors: Anchor[];
  row: number | null;
}

/** Fewest first, keeping the problem; the nearest field is tried alone before the halves. */
async function narrow(uses: Use[], shows: Shows): Promise<Use[]> {
  let left = uses;
  if (left.length > 1 && (await shows(left.slice(0, 1)))) return left.slice(0, 1);
  while (left.length > 1) {
    const half = Math.ceil(left.length / 2);
    const [first, second] = [left.slice(0, half), left.slice(half)];
    if (await shows(first)) left = first;
    else if (await shows(second)) left = second;
    else break;
  }
  return left;
}

export async function blame(
  content: ScreenContent,
  found: Broken,
  uses: readonly Use[],
  shows: Shows,
): Promise<Blame | undefined> {
  const copy = new Set(content.fields.filter((f) => f.copy).map((f) => f.name));
  const rank = (u: Use) => nearness(content, u.field, found.anchors) * 10 + Number(u.row !== found.row);
  const near = [...uses].sort((a, b) => rank(a) - rank(b));
  const data = near.filter((u) => !copy.has(u.field));
  // The interface's own words are blamed only when the data alone does not break it.
  const from = data.length > 0 && (await shows(data)) ? data : (await shows(near)) ? near : undefined;
  if (!from) return undefined;
  const left = await narrow(from, shows);
  const use = left[0] as Use;
  return { use, uses: left, together: left.length > 1, translated: left.some((u) => copy.has(u.field)) };
}

export interface Fit {
  from: number | undefined;
  fits: number | undefined;
}

/** The two sizes to halve between, after looking at one that is likely the edge. */
async function around(
  at: (size: number) => Promise<boolean>,
  [fine, breaks]: [number, number],
  near: number | undefined,
): Promise<[number, number]> {
  if (near === undefined || near <= fine || near > breaks) return [fine, breaks];
  if (!(await at(near))) return [near, breaks];
  return (await at(near - 1)) ? [fine, near - 1] : [near - 1, near];
}

/** The smallest size that breaks, halved down from the one that did. `near` is where it broke
    elsewhere, looked at first: often it is the same here. */
export async function longestFit(content: ScreenContent, use: Use, shows: Shows, near?: number): Promise<Fit> {
  const field = content.fields.find((f) => f.name === use.field);
  const size = field && valuesOf(field).find((v) => v.id === use.value)?.size;
  if (!size) return { from: undefined, fits: undefined };
  const at = (n: number) => shows([{ ...use, size: n }]);
  if (use.size <= size.min || (await at(size.min))) return { from: Math.min(use.size, size.min), fits: undefined };
  let [fine, breaks] = await around(at, [size.min, use.size], near);
  while (breaks - fine > 1) {
    const middle = Math.floor((fine + breaks) / 2);
    if (await at(middle)) breaks = middle;
    else fine = middle;
  }
  return { from: breaks, fits: fine };
}
