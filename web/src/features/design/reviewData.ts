/* A design's comments and decisions: read again every 5 s while the tab is visible, so an agent's
   fix appears, and written one item at a time. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkDesignChangesResponse,
  checkDesignComment,
  checkDesignDecision,
  checkDesignReviewResponse,
  type DesignCommentRequest,
  type DesignDecisionRequest,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, write } from '../../app/api.js';
import { pathOf } from './data.js';

export function useDesignReview(project: string) {
  return useQuery({
    queryKey: ['design-review', project],
    queryFn: () => getJson(`${pathOf(project)}/review`, checkDesignReviewResponse),
    refetchInterval: 5000,
  });
}

/** What differs between two versions; a version never changes, so it is asked once. */
export function useDesignChanges(project: string, version: string, against: string) {
  return useQuery({
    queryKey: ['design-changes', project, version, against],
    queryFn: () =>
      getJson(`${pathOf(project)}/versions/${version}/changes?against=${against}`, checkDesignChangesResponse),
    staleTime: Infinity,
  });
}

const json = async (method: string, body: unknown) => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
  csrf: await csrfToken(),
});

export interface Decide {
  screen: string;
  /** Null removes the screen's decision. */
  request: DesignDecisionRequest | null;
}

export function useReviewWrites(project: string) {
  const client = useQueryClient();
  const onSettled = () => client.invalidateQueries({ queryKey: ['design-review', project] });
  const comments = `${pathOf(project)}/comments`;
  const add = useMutation({
    mutationFn: async (request: DesignCommentRequest) =>
      write(comments, await json('POST', request), checkDesignComment),
    onSettled,
  });
  const move = useMutation({
    mutationFn: async ({ id, step }: { id: string; step: 'resolve' | 'reopen' }) =>
      write(`${comments}/${id}/${step}`, { method: 'POST', csrf: await csrfToken() }, checkDesignComment),
    onSettled,
  });
  const decide = useMutation({
    mutationFn: async ({ screen, request }: Decide) => {
      const path = `${pathOf(project)}/decisions/${screen}`;
      if (request === null) await deletePath(path);
      else await write(path, await json('PUT', request), checkDesignDecision);
    },
    onSettled,
  });
  const error = add.error ?? move.error ?? decide.error;
  const reset = () => [add, move, decide].forEach((m) => m.reset());
  return { add, move, decide, error, reset, saving: add.isPending || move.isPending || decide.isPending };
}
