/* A design's directions: one list, read again every 2 s while the tab is visible; a direction's
   files are asked for only when its head has moved. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkDesignDirectionResponse,
  checkDesignDirectionsResponse,
  checkDesignDirectionUseResponse,
  checkDesignFilesResponse,
  type DesignDirectionsResponse,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, write } from '../../app/api.js';
import { pathOf } from '../design/data.js';
import { parseDesign } from '../design/model.js';

export type Direction = DesignDirectionsResponse['directions'][number];

const listPath = (project: string) => `${pathOf(project)}/directions`;

export function useDirections(project: string, enabled = true) {
  return useQuery({
    queryKey: ['directions', project],
    queryFn: () => getJson(listPath(project), checkDesignDirectionsResponse),
    refetchInterval: 2000,
    staleTime: 0,
    enabled,
  });
}

/** One direction, for its own Review. */
export function useDirection(project: string, id: string) {
  return useQuery({
    queryKey: ['directions', project, id],
    queryFn: () => getJson(`${listPath(project)}/${encodeURIComponent(id)}`, checkDesignDirectionResponse),
    refetchInterval: 2000,
    staleTime: 0,
  });
}

/** A direction's files at one checkpoint. They never change; unused ones are let go after a minute. */
export function useDirectionFiles(project: string, id: string, head: string | undefined) {
  return useQuery({
    queryKey: ['direction-files', project, id, head],
    queryFn: async () => {
      const path = `${pathOf(project)}/versions/${head}/files?direction=${encodeURIComponent(id)}`;
      const answer = await getJson(path, checkDesignFilesResponse);
      return { version: answer.version, parsed: parseDesign(answer) };
    },
    enabled: head !== undefined,
    staleTime: Infinity,
    gcTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useDirectionWrites(project: string) {
  const client = useQueryClient();
  const onSettled = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['directions', project] }),
      client.invalidateQueries({ queryKey: ['design', project] }),
    ]);
  const post = async (value?: unknown) => ({
    method: 'POST',
    csrf: await csrfToken(),
    ...(value === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) }),
  });
  const use = useMutation({
    mutationFn: async ({ id, head }: { id: string; head: string }) =>
      write(`${listPath(project)}/${id}/use`, await post({ head }), checkDesignDirectionUseResponse),
    onSettled,
  });
  const close = useMutation({
    mutationFn: async (id: string) =>
      write(`${listPath(project)}/${id}/close`, await post(), checkDesignDirectionResponse),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deletePath(`${listPath(project)}/${id}`),
    onSettled,
  });
  return { use, close, remove };
}
