/* A design's answers. The head is polled every 2 s while the tab is visible; a version's files
   never change, so they are kept by version id and asked for once. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { checkDesignFilesResponse, checkDesignResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { parseDesign } from './model.js';

export const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}/design`;

/** `live` polls for a new head; a Home row asks once. */
export function useDesign(project: string, live = true) {
  return useQuery({
    queryKey: ['design', project],
    queryFn: () => getJson(pathOf(project), checkDesignResponse),
    refetchInterval: live ? 2000 : false,
    staleTime: live ? 0 : 5000,
  });
}

export function useDesignFiles(project: string, version: string | undefined) {
  return useQuery({
    queryKey: ['design-files', project, version],
    queryFn: async () => {
      const answer = await getJson(`${pathOf(project)}/versions/${version}/files`, checkDesignFilesResponse);
      return { version: answer.version, parsed: parseDesign(answer) };
    },
    enabled: version !== undefined,
    staleTime: Infinity,
    gcTime: Infinity,
    // The version on screen stays until the next one has arrived.
    placeholderData: keepPreviousData,
  });
}
