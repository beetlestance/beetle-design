/* A design's answers. The head is read again when the stream says so (../live), else every 2 s
   while the tab is visible; a version's files never change, so they are kept by version id and
   asked for once while anything shows them. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { checkDesignResponse, type DesignResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { useLive } from '../live/useLive.js';
import { historyRead } from './backgroundReads.js';
import { readVersionFiles, rememberFiles } from './missingFiles.js';
import { parseDesign } from './model.js';

export const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}/design`;

/** `live` polls for a new head; a Home row asks once, and `off` not at all. */
export function useDesign(project: string, live: boolean | 'off' = true) {
  const heard = useLive(project, live === true);
  return useQuery({
    queryKey: ['design', live === 'off' ? undefined : project],
    queryFn: ({ signal }) => getJson(pathOf(project), checkDesignResponse, signal),
    enabled: live !== 'off',
    refetchInterval: live === true && !heard ? 2000 : false,
    staleTime: live === true ? 0 : 5000,
  });
}

/** A version nothing shows or compares is let go after this long: its files and all read from them
    are large. */
const FILES_KEPT_MS = 45_000;

/** A version's files, parsed: they never change. */
export const filesQuery = (project: string, version: string | undefined, background = true) => ({
  queryKey: ['design-files', project, version],
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const read = () => readVersionFiles(project, `${pathOf(project)}/versions/${version}/files`, signal);
    const answer = await (background ? historyRead(signal, read) : read());
    const parsed = parseDesign(answer);
    if (parsed.ok) {
      parsed.design.project = project;
      rememberFiles(project, answer, parsed.design);
    }
    return { version: answer.version, parsed };
  },
  enabled: version !== undefined,
  staleTime: Infinity,
  gcTime: FILES_KEPT_MS,
});

export function useDesignFiles(project: string, version: string | undefined, background = false) {
  // The version on screen stays until the next one has arrived.
  return useQuery({
    ...filesQuery(project, version, background),
    ...(version === undefined ? {} : { placeholderData: keepPreviousData }),
  });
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
