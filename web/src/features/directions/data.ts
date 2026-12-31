/* A design's directions: one list, read again when the stream says so (../live), else every 2 s
   while the tab is visible; a direction's files are asked for only when its head has moved. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkDesignDirectionResponse,
  checkDesignDirectionUseResponse,
  checkDesignDirectionsResponse,
  checkDesignFilesResponse,
  checkDesignPicksResponse,
  type DesignDirectionsResponse,
  type DesignPicksRequest,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, write } from '../../app/api.js';
import { pathOf } from '../design/data.js';
import { useLive } from '../live/useLive.js';
import { parseDesign } from '../design/model.js';

export type Direction = DesignDirectionsResponse['directions'][number];
export type PicksRequest = DesignPicksRequest;

const listPath = (project: string) => `${pathOf(project)}/directions`;

/** `every`: how often it is read again; a view that only says how many there are asks seldom. */
export function useDirections(project: string, { enabled = true, every = 2000 } = {}) {
  const heard = useLive(project, enabled);
  return useQuery({
    queryKey: ['directions', project],
    queryFn: () => getJson(listPath(project), checkDesignDirectionsResponse),
    refetchInterval: heard ? false : every,
    staleTime: 0,
    enabled,
  });
}

/** A direction's files at one checkpoint. They never change; unused ones are let go after a minute. */
export const directionFilesQuery = (project: string, id: string, head: string | undefined) => ({
  queryKey: ['direction-files', project, id, head],
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const path = `${pathOf(project)}/versions/${head}/files?direction=${encodeURIComponent(id)}`;
    const answer = await getJson(path, checkDesignFilesResponse, signal);
    // The id says whose they are, where the files of the one asked for before are still held.
    const parsed = parseDesign(answer);
    if (parsed.ok) {
      parsed.design.project = project;
      parsed.design.direction = id;
    }
    return { id, version: answer.version, parsed };
  },
  enabled: head !== undefined,
  staleTime: Infinity,
  gcTime: 60_000,
});

export function useDirectionFiles(project: string, id: string, head: string | undefined) {
  return useQuery({ ...directionFilesQuery(project, id, head), placeholderData: keepPreviousData });
}

const posted = async (value?: unknown) => ({
  method: 'POST',
  csrf: await csrfToken(),
  ...(value === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) }),
});

const sendPicks = async (project: string, request: PicksRequest) =>
  write(`${listPath(project)}/picks`, await posted(request), checkDesignPicksResponse);

/** What making the next version from these picks would also change; changes nothing. */
export function usePicksPreview(project: string, request: PicksRequest) {
  return useQuery({
    queryKey: ['picks-preview', project, request],
    queryFn: () => sendPicks(project, { ...request, dryRun: true }),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
}

export function useDirectionWrites(project: string) {
  const client = useQueryClient();
  const onSettled = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['directions', project] }),
      client.invalidateQueries({ queryKey: ['design', project] }),
    ]);
  const make = useMutation({ mutationFn: (request: PicksRequest) => sendPicks(project, request), onSettled });
  /** The whole variant, as the person saw it, made the design's next version. */
  const use = useMutation({
    mutationFn: async ({ id, head }: { id: string; head: string }) =>
      write(`${listPath(project)}/${id}/use`, await posted({ head }), checkDesignDirectionUseResponse),
    onSettled,
  });
  const close = useMutation({
    mutationFn: async (id: string) =>
      write(`${listPath(project)}/${id}/close`, await posted(), checkDesignDirectionResponse),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deletePath(`${listPath(project)}/${id}`),
    onSettled,
  });
  return { make, use, close, remove };
}
