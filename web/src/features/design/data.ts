/* A design's answers. The head is read again when the stream says so (../live), else every 2 s
   while the tab is visible; a version's files never change, so they are kept by version id and
   asked for once while anything shows them. */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { checkDesignResponse, type DesignResponse } from '@beetle-design/contracts';
import { getJson, notFound } from '../../app/api.js';
import { useLive } from '../live/useLive.js';
import { historyRead } from './backgroundReads.js';
import { readVersionFiles } from './missingFiles.js';
import { parseDesign } from './model.js';

export const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}/design`;

const designQuery = (project: string | undefined, path: string) => ({
  queryKey: ['design', project],
  queryFn: ({ signal }: { signal: AbortSignal }) => getJson(path, checkDesignResponse, signal),
});

/** The design's versions as far as the page's own `useDesign` has them; never asks. */
export const useKnownDesign = (project: string) =>
  useQuery({ ...designQuery(project, pathOf(project)), enabled: false }).data;

/** `live` polls for a new head; a Home row asks once, and `off` not at all. A design that is not
    there is neither polled nor listened for. */
export function useDesign(project: string, live: boolean | 'off' = true) {
  const query = designQuery(live === 'off' ? undefined : project, pathOf(project));
  // Read as of this draw: the query below draws again when its answer arrives.
  const missing = notFound(useQueryClient().getQueryState(query.queryKey)?.error);
  const heard = useLive(project, live === true && !missing);
  return useQuery({
    ...query,
    enabled: live !== 'off',
    refetchInterval: (asked) => (live === true && !heard && !notFound(asked.state.error) ? 2000 : false),
    staleTime: live === true ? 0 : 5000,
  });
}

/** A version nothing shows or compares is let go after this long: all that is read from its files
    is large. Their text is kept a little longer (./missingFiles). */
const FILES_KEPT_MS = 45_000;

/** A version's files, parsed: they never change. */
export const filesQuery = (project: string, version: string | undefined, background = true) => ({
  queryKey: ['design-files', project, version],
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const filesOf = (id: string) => `${pathOf(project)}/versions/${id}/files`;
    const read = () => readVersionFiles({ project, version: version ?? '', pathOf: filesOf }, background, signal);
    const answer = await (background ? historyRead(signal, read) : read());
    const parsed = parseDesign(answer);
    if (parsed.ok) parsed.design.project = project;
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
