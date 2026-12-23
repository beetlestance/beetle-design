/* Which sides a project has, and the pairs an Admin corrects. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { checkSidesResponse } from '@beetle-design/contracts';
import { csrfToken, getJson, write } from '../../app/api.js';
import type { PairKind } from './pairing.js';

const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}`;

export function useSidesAnswer(project: string) {
  return useQuery({
    queryKey: ['sides', project],
    queryFn: () => getJson(`${pathOf(project)}/sides`, checkSidesResponse),
  });
}

export interface PairChange {
  kind: PairKind;
  implementation: string;
  /** The design's side; null for "not in the design", undefined to pair by id again. */
  design: string | null | undefined;
}

export function usePairChange(project: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, implementation, design }: PairChange) => {
      const path = `${pathOf(project)}/pairs/${kind}/${encodeURIComponent(implementation)}`;
      const csrf = await csrfToken();
      const init: RequestInit & { csrf: string } =
        design === undefined
          ? { method: 'DELETE', csrf }
          : { method: 'PUT', csrf, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ design }) };
      return write(path, init, checkSidesResponse);
    },
    onSuccess: (answer) => client.setQueryData(['sides', project], answer),
  });
}
