/* What the installation says cannot be walked in a version (docs/system/designs.md#ways): asked once
   for a version, and listed by Checks, the panel and Changes. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkDesignWaysResponse, type DesignWaysResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { pathOf } from './data.js';
import type { Design } from './model.js';

export type WayFinding = DesignWaysResponse['findings'][number];

export const NO_WAY = 'no way there';

export function useDesignWays(project: string, { versionId, direction }: Design) {
  const query = direction === undefined ? '' : `?direction=${direction}`;
  return useQuery({
    queryKey: ['design-ways', project, direction ?? '', versionId],
    queryFn: ({ signal }) =>
      getJson(`${pathOf(project)}/versions/${versionId}/ways${query}`, checkDesignWaysResponse, signal),
    staleTime: Infinity,
  });
}

/** The states nothing leads to, as `screen/state`, and the flows that cannot be walked. */
export function useNoWay(project: string, design: Design) {
  const { data } = useDesignWays(project, design);
  return useMemo(
    () => ({
      states: new Set(
        data?.findings
          .filter((f) => f.kind === 'unreached')
          .flatMap((f) => (f.states ?? []).map((state) => `${f.screen}/${state}`)),
      ),
      flows: new Set(data?.flows.filter((f) => f.broken).map((f) => f.id)),
    }),
    [data],
  );
}
