/* The comparison's data: the project's revisions (paged, newest first), the comparison index of
   one pair (cached per pair; ids never change, so it is asked once) and a changed pair's
   regions (cached per pair of hashes). Every answer is checked against its contract. */
import { useEffect, useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  checkChangedRegionsResponse,
  checkComparisonResponse,
  checkRevisionListResponse,
  type ChangedRegionsResponse,
  type RevisionListResponse,
} from '@beetle-design/contracts';
import { ApiError, getJson } from '../../../app/api.js';
import { loadRevision } from '../useRevision.js';
import { isRevisionId } from './link.js';
import { buildIndex } from './matching.js';

export type RevisionItem = RevisionListResponse['revisions'][number];
export type Regions = ChangedRegionsResponse;

const PAGE = 50;
const path = (project: string) => `/projects/${encodeURIComponent(project)}`;

/** Answers that say the link names no revision of this project: asking again cannot help. */
const NOT_HERE = new Set(['revision_not_found', 'revision_in_other_project', 'project_not_found', 'invalid_request']);
export const notHere = (error: unknown) => error instanceof ApiError && NOT_HERE.has(error.code);
/** Other failures are asked once more, soon. */
const AGAIN_MS = 300;

/** The project's revisions, newest first, a page at a time. */
export function useRevisionList(project: string, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: ['revisions', project],
    queryFn: ({ pageParam, signal }) =>
      getJson(
        `${path(project)}/revisions?limit=${PAGE}${pageParam ? `&cursor=${pageParam}` : ''}`,
        checkRevisionListResponse,
        signal,
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.next ?? undefined,
    enabled,
    staleTime: 5_000,
  });
  const revisions = useMemo(() => query.data?.pages.flatMap((p) => p.revisions) ?? [], [query.data]);
  return { query, revisions, total: query.data?.pages[0]?.total };
}

export type RevisionList = ReturnType<typeof useRevisionList>;

/** The revisions that arrived before `after`, newest first; more pages are fetched until
    `after` is found, so "previous" is always the one just before it. */
export function useEarlier(project: string, after: string) {
  const list = useRevisionList(project);
  const at = list.revisions.findIndex((r) => r.id === after);
  const { hasNextPage, isFetching, isError, fetchNextPage } = list.query;
  useEffect(() => {
    if (at < 0 && hasNextPage && !isFetching && !isError) void fetchNextPage({ cancelRefetch: false });
  }, [at, hasNextPage, isFetching, isError, fetchNextPage]);
  const earlier = at < 0 ? [] : list.revisions.slice(at + 1);
  return { list, earlier, previous: earlier[0], found: at >= 0 };
}

/** The comparison index of `before` and `after` (revision ids). A Before that is no revision id
    is not asked about: it is not here. */
export function useComparison(project: string, before: string | undefined, after: string) {
  return useQuery({
    queryKey: ['compare', project, before, after],
    queryFn: ({ signal }) =>
      getJson(
        `${path(project)}/compare?before=${encodeURIComponent(before ?? '')}&after=${encodeURIComponent(after)}`,
        checkComparisonResponse,
        signal,
      ).then(buildIndex),
    enabled: before !== undefined && isRevisionId(before),
    staleTime: Infinity,
    retry: (count, error) => count < 1 && !notHere(error),
    retryDelay: AGAIN_MS,
  });
}

const busy = (error: unknown) => error instanceof ApiError && error.code === 'regions_busy';
/** Busy answers wait as long as the installation asked; up to ten tries. */
const BUSY_TRIES = 10;

/** Where two images differ. The installation queues a few comparisons; when it is full it
    answers `regions_busy` with `Retry-After`, and this asks again after that wait. */
export function useRegions(project: string, before: string | undefined, after: string | undefined) {
  return useQuery({
    queryKey: ['regions', project, before, after],
    queryFn: ({ signal }) =>
      getJson(
        `${path(project)}/compare/regions?before=${before ?? ''}&after=${after ?? ''}`,
        checkChangedRegionsResponse,
        signal,
      ),
    enabled: before !== undefined && after !== undefined && before !== after,
    staleTime: Infinity,
    retry: (count, error) => (busy(error) ? count < BUSY_TRIES : count < 1),
    retryDelay: (_count, error) => (busy(error) ? ((error as ApiError).retryAfter ?? 2) * 1000 : AGAIN_MS),
  });
}

/** The Before revision itself, for what the comparison index does not carry: a removed case's
    title and its captures' thumbnails. Asked only when needed. */
export function useBeforeModel(project: string, before: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['revision', project, before],
    queryFn: ({ signal }) => loadRevision(project, before ?? '', signal),
    gcTime: 60000,
    enabled: enabled && before !== undefined && isRevisionId(before),
    staleTime: Infinity,
    retry: (count, error) => count < 1 && !notHere(error),
    retryDelay: AGAIN_MS,
  });
}
