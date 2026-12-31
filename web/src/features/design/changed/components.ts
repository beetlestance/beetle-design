/* Which components are drawn from something else than at the last named version: the component's
   own file differs, or one it places does, however far in. Styles and tokens are not looked at, so that a change to them does not mark every
   component. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usedBy } from '@beetle-design/contracts/attributes';
import { usesIn } from '../../../../frame/expand.js';
import { filesQuery } from '../data.js';
import { parseComponent } from '../markup.js';
import type { Design } from '../model.js';
import type { Workspace } from '../workspace.js';

function placedIn(source: string): string[] {
  const content = parseComponent(source).querySelector('template')?.content;
  return content ? usesIn(content).map((use) => usedBy(use.localName) ?? '') : [];
}

/** Without an earlier design to read, every component is new to it, as every screen is. */
export function changedSince(now: Design, before: Design | undefined): Set<string> {
  const was = before?.components;
  const changed = new Set(
    Object.entries(now.components).flatMap(([name, source]) => (was?.[name] === source ? [] : [name])),
  );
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
