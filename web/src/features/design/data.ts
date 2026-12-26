/* A design's answers. The head is polled every 2 s while the tab is visible; a version's files
   never change, so they are kept by version id and asked for once while anything shows them. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { checkDesignFilesResponse, checkDesignResponse, type DesignResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { parseDesign } from './model.js';

export const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}/design`;

/** `live` polls for a new head; a Home row asks once, and `off` not at all. */
export function useDesign(project: string, live: boolean | 'off' = true) {
  return useQuery({
    queryKey: ['design', project],
    queryFn: () => getJson(pathOf(project), checkDesignResponse),
    enabled: live !== 'off',
    refetchInterval: live === true ? 2000 : false,
    staleTime: live === true ? 0 : 5000,
  });
}

/** A version nothing shows or compares is let go after this long: its files and all read from them
    are large. */
const FILES_KEPT_MS = 5 * 60_000;

/** A version's files, parsed: they never change. */
export const filesQuery = (project: string, version: string | undefined) => ({
  queryKey: ['design-files', project, version],
  queryFn: async () => {
    const answer = await getJson(`${pathOf(project)}/versions/${version}/files`, checkDesignFilesResponse);
    const parsed = parseDesign(answer);
    if (parsed.ok) parsed.design.project = project;
    return { version: answer.version, parsed };
  },
  enabled: version !== undefined,
  staleTime: Infinity,
  gcTime: FILES_KEPT_MS,
});

export function useDesignFiles(project: string, version: string | undefined) {
  // The version on screen stays until the next one has arrived.
  return useQuery({ ...filesQuery(project, version), placeholderData: keepPreviousData });
}

/** A version's design as it was read; `failed` when it could not be. */
export function useDrawnVersion(project: string, answer: DesignResponse | undefined, id: string | undefined) {
  const { data, isError } = useDesignFiles(project, id);
  if (!data) return { version: undefined, design: undefined, failed: isError };
  const { version, parsed } = data;
  return {
    version: answer?.versions.find((v) => v.id === version.id) ?? version,
    design: parsed.ok ? parsed.design : undefined,
    failed: isError || !parsed.ok,
  };
}
