import { useQuery } from '@tanstack/react-query';
import { checkProjectsResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: ({ signal }) => getJson('/projects?summary=home', checkProjectsResponse, signal),
    // Screenshots are compared in the background; the counts move when that ends.
    refetchInterval: (query) =>
      query.state.data?.projects.some(({ latest }) => latest?.review.comparing) ? 5_000 : false,
  });
}
