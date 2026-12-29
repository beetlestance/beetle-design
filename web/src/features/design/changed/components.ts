/* Which components are drawn from something else than at the last named version: the component's
   own file differs, or one it places does, however far in. Where a press leads is left out, as for
   screens. Styles and tokens are not looked at, so that a change to them does not mark every
   component. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { leadsOf, withoutUnpointedIds } from '@beetle-design/contracts/leads';
import { filesQuery } from '../data.js';
import { parseComponent } from '../markup.js';
import type { Design } from '../model.js';
import type { Workspace } from '../workspace.js';

const placedIn = (source: string): string[] =>
  [...(parseComponent(source).querySelector('template')?.content.querySelectorAll('bd-use') ?? [])].map(
    (use) => use.getAttribute('name') ?? '',
  );

/** Each component's source as a reader sees it. */
function seenIn({ components, html, css }: Design): Map<string, string> {
  const own = Object.entries(components);
  const { strip } = leadsOf({ components: own, screens: Object.values(html), css });
  return new Map(own.map(([name, source]) => [name, withoutUnpointedIds(strip(source))]));
}

/** Without an earlier design to read, every component is new to it, as every screen is. */
function changedSince(now: Design, before: Design | undefined): Set<string> {
  const was = before && seenIn(before);
  const changed = new Set([...seenIn(now)].flatMap(([name, source]) => (was?.get(name) === source ? [] : [name])));
  const placed = new Map(Object.entries(now.components).map(([name, source]) => [name, placedIn(source)]));
  for (let grew = true; grew;) {
    grew = false;
    for (const [name, inside] of placed)
      if (!changed.has(name) && inside.some((other) => changed.has(other))) {
        changed.add(name);
        grew = true;
      }
  }
  return changed;
}

/** Undefined until both versions are read. */
export function useChangedComponents({ project, version, design }: Workspace, previous: string | undefined) {
  const { data } = useQuery({ ...filesQuery(project, previous), enabled: previous !== undefined });
  return useMemo(() => {
    // The files on screen may still be another version's.
    if (!design || design.versionId !== version.id || !data) return undefined;
    return changedSince(design, data.parsed.ok ? data.parsed.design : undefined);
  }, [design, version.id, data]);
}
