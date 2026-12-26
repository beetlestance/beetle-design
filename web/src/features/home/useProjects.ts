import { useQuery } from '@tanstack/react-query';
import { checkProjectsResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: ({ signal }) => getJson('/projects?summary=home', checkProjectsResponse, signal),
  });
}
