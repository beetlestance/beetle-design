/* For each place a finding shows at, a page seen there that has it: the value that does it alone
   where that is enough, at the smallest size that breaks there, else what the run's own page of
   that place had. A place without such a page is not listed. */
import { blame, longestFit, type Shows } from './attribute.js';
import { together } from './going.js';
import type { Observed, Page } from './observed.js';
import type { Place } from './places.js';
import type { Use } from './rounds.js';
import type { ScreenContent } from './screen.js';

/** The values a set had there, narrowed: the finding's own field where that is enough. */
async function again(content: ScreenContent, one: Observed, seen: readonly Use[], shows: Shows) {
  const own = seen.filter((u) => u.field === one.field);
  const found = own.length > 0 ? await blame(content, one, own, shows) : undefined;
  return (found ?? (await blame(content, one, seen, shows)))?.uses;
}

async function pageFor(content: ScreenContent, one: Observed, place: string, shows: Shows): Promise<Page | null> {
  const seen = one.seenIn.get(place);
  const base = (await shows(one.uses)) ? one.uses : seen && (await again(content, one, seen, shows));
  if (!base) return null;
  const [use, other] = base;
  if (!use) return { uses: base, from: undefined, fits: undefined };
  if (other) return { uses: base, from: use.size || undefined, fits: undefined };
  const fit = await longestFit(content, use, shows, one.from);
  return { uses: fit.from === undefined ? base : [{ ...use, size: fit.from }], ...fit };
}

/** A finding's pages are all in its own state, which is the state opening it shows. */
export const pageKey = (members: readonly Observed[], place: string) => `${members[0]?.state}|${place}`;

/** One page for each place of each finding, from the first of its breaks that has one there. */
export async function settle(
  content: ScreenContent,
  findings: readonly Observed[][],
  places: readonly Place[],
  showsAt: (one: Observed, state: string, place: Place) => Shows | undefined,
): Promise<void> {
  async function at(members: readonly Observed[], place: Place) {
    for (const one of members) {
      if (!one.places.includes(place.id)) continue;
      const key = pageKey(members, place.id);
      const state = members[0]?.state ?? one.state;
      const shows = one.pages.has(key) ? undefined : showsAt(one, state, place);
      if (shows) one.pages.set(key, await pageFor(content, one, place.id, shows));
      if (one.pages.get(key)) break;
    }
  }
  // No finding or place reads what another writes.
  await together(findings.flatMap((members) => places.map((place) => at(members, place))));
}
