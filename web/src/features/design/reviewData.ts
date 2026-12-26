/* A design's comments and decisions: read again every 5 s while the tab is visible, so an agent's
   fix appears, and written one item at a time. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  checkDesignChangesResponse,
  checkDesignComment,
  checkDesignDecision,
  checkDesignReviewResponse,
  checkDesignSorted,
  type DesignCommentRequest,
  type DesignDecisionRequest,
  type DesignReviewResponse,
  type DesignSortRequest,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, write } from '../../app/api.js';
import { pathOf } from './data.js';

/** Sends a request about the design, or about the direction of it named. */
const inDirection = (path: string, direction: string | undefined) =>
  direction === undefined ? path : `${path}?direction=${direction}`;

export function useDesignReview(project: string, direction?: string, enabled = true) {
  const [params] = useSearchParams();
  // Approvals stand differently on an older version; a direction has none.
  const named = params.get('version');
  const version = direction === undefined && named !== null && /^[0-9a-f]{32}$/.test(named) ? named : undefined;
  const path = inDirection(`${pathOf(project)}/review`, direction);
  return useQuery({
    queryKey: ['design-review', project, direction ?? '', version ?? ''],
    queryFn: () => getJson(version ? `${path}?version=${version}` : path, checkDesignReviewResponse),
    refetchInterval: 5000,
    enabled,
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
  state: string;
  /** Null removes the state's decision. */
  request: DesignDecisionRequest | null;
}

export function useReviewWrites(project: string, direction?: string) {
  const client = useQueryClient();
  const onSettled = () => {
    // A direction's comment counts come with the list of directions.
    if (direction !== undefined) void client.invalidateQueries({ queryKey: ['directions', project] });
    return client.invalidateQueries({ queryKey: ['design-review', project] });
  };
  const comments = `${pathOf(project)}/comments`;
  const add = useMutation({
    mutationFn: async (request: DesignCommentRequest) =>
      write(inDirection(comments, direction), await json('POST', request), checkDesignComment),
    onSettled,
  });
  const move = useMutation({
    /** `text`: a reply's words, or what is still wrong on reopening. */
    mutationFn: async ({ id, step, text }: { id: string; step: 'resolve' | 'reopen' | 'reply'; text?: string }) =>
      write(
        inDirection(`${comments}/${id}/${step}`, direction),
        text === undefined ? { method: 'POST', csrf: await csrfToken() } : await json('POST', { text }),
        checkDesignComment,
      ),
    onSettled,
  });
  const edit = useMutation({
    mutationFn: async ({ id, text }: { id: string; text: string }) =>
      write(inDirection(`${comments}/${id}`, direction), await json('PATCH', { text }), checkDesignComment),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deletePath(inDirection(`${comments}/${id}`, direction)),
    onSettled,
  });
  const decide = useMutation({
    mutationFn: async ({ screen, state, request }: Decide) => {
      const path = `${pathOf(project)}/decisions/${screen}`;
      if (request === null) await deletePath(`${path}?state=${state}`);
      else await write(path, await json('PUT', request), checkDesignDecision);
    },
    onSettled,
  });
  // Shown at once, so what is left to sort is right before the review is read again.
  const change = (next: (sorted: DesignReviewResponse['sorted']) => DesignReviewResponse['sorted']) =>
    client.setQueriesData<DesignReviewResponse>(
      { queryKey: ['design-review', project, ''] },
      (was) => was && { ...was, sorted: next(was.sorted) },
    );
  const sort = useMutation({
    mutationFn: async (request: DesignSortRequest) =>
      write(`${pathOf(project)}/sorted`, await json('POST', request), checkDesignSorted),
    onSuccess: (entry) => {
      const isSame = (s: typeof entry) =>
        s.screen === entry.screen && s.field === entry.field && s.problem === entry.problem;
      change((sorted) => [...sorted.filter((s) => !isSame(s)), entry]);
    },
    onSettled,
  });
  const unsort = useMutation({
    mutationFn: (id: string) => deletePath(`${pathOf(project)}/sorted/${id}`),
    onSuccess: (_, id) => change((sorted) => sorted.filter((s) => s.id !== id)),
    onSettled,
  });
  /** Calls back also when the entry's own row is gone by then, which mutate's callbacks do not. A
      failure stays in unsort.error. */
  const undo = (id: string, onUndone: () => void) => {
    unsort.mutateAsync(id).then(onUndone, () => undefined);
  };
  const all = [add, move, edit, remove, decide, sort, unsort];
  const error = all.find((m) => m.error)?.error ?? null;
  const reset = () => all.forEach((m) => m.reset());
  return { add, move, edit, remove, decide, sort, unsort, undo, error, reset, saving: all.some((m) => m.isPending) };
}
