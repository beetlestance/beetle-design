/* Which sides a project has. */
import { useQuery } from '@tanstack/react-query';
import { checkSidesResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';

export function useSidesAnswer(project: string) {
  return useQuery({
    queryKey: ['sides', project],
    queryFn: ({ signal }) => getJson(`/projects/${encodeURIComponent(project)}/sides`, checkSidesResponse, signal),
  });
}
