/* A design's comments and decisions: read again when the stream says so (../live), else every 5 s
   while the tab is visible, so an agent's fix appears; written one item at a time. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  checkDesignApprovalsResponse,
  checkDesignChangesResponse,
  checkDesignComment,
  checkDesignDecision,
  checkDesignReviewResponse,
  checkDesignSorted,
  type DesignCommentRequest,
  type DesignDecisionRequest,
  type DesignResponse,
  type DesignReviewResponse,
  type DesignSortRequest,
  type ReplyRef,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, unconfirmedWrite, write } from '../../app/api.js';
import { useLive } from '../live/useLive.js';
import { pathOf, useKnownDesign } from './data.js';
import { newestNamed } from './versions.js';
import { askedVersion } from './view.js';

/** Sends a request about the design, or about the direction of it named. */
const inDirection = (path: string, direction: string | undefined) =>
  direction === undefined ? path : `${path}?direction=${direction}`;

/** The version whose standings are those of the one on screen; none is the head's. The newest named
    one is asked for by its id, so the answer stays the same one while a draft is saved. */
function standingsOf(asked: string | null, answer: DesignResponse | undefined): string | undefined {
  if (asked === null) return answer && newestNamed(answer.versions)?.id;
  return /^[0-9a-f]{32}$/.test(asked) ? asked : undefined;
}

export function useDesignReview(project: string, direction?: string, enabled = true) {
  const [params] = useSearchParams();
  const asked = askedVersion(params);
  const answer = useKnownDesign(project);
  // Approvals stand differently on another version than the head; a direction has none.
  const version = direction === undefined ? standingsOf(asked, answer) : undefined;
  const path = inDirection(`${pathOf(project)}/review`, direction);
  const heard = useLive(project, enabled);
  return useQuery({
    queryKey: ['design-review', project, direction ?? '', version ?? ''],
    queryFn: ({ signal }) => getJson(version ? `${path}?version=${version}` : path, checkDesignReviewResponse, signal),
    refetchInterval: heard ? false : 5000,
    // Asked once: not before it is known which version the address means.
    enabled: enabled && (direction !== undefined || asked !== null || answer !== undefined),
    // The same comments stay while the version on screen moves.
    placeholderData: (before, query) =>
      query?.queryKey[1] === project && query.queryKey[2] === (direction ?? '') ? before : undefined,
  });
}

/** What differs between two versions; a version never changes, so it is asked once. */
export function useDesignChanges(project: string, version: string, against: string) {
  return useQuery({
    queryKey: ['design-changes', project, version, against],
    queryFn: ({ signal }) =>
      getJson(`${pathOf(project)}/versions/${version}/changes?against=${against}`, checkDesignChangesResponse, signal),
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
  /** Called once it is saved, before the review is read again. */
  then?: () => void;
}

export interface ApproveParts {
  components: string[];
  pages: string[];
  /** Play's, by name. */
  interactions?: string[];
  /** Null removes their approvals. */
  version: string | null;
  /** Approve them by themselves, settling no state. */
  alone?: boolean;
  /** States approved in the same action. */
  states?: { screen: string; states: string[] }[];
  /** Called once it is saved, before the review is read again. */
  then?: (() => void) | undefined;
}

async function writeParts(project: string, asked: ApproveParts) {
  const { components, pages, interactions = [], version, alone, states } = asked;
  const path = `${pathOf(project)}/approvals`;
  if (version !== null)
    return void (await write(
      path,
      await json('PUT', {
        version,
        components,
        pages,
        ...(interactions.length > 0 && { interactions }),
        ...(alone && { alone }),
        ...(states?.length && { states }),
      }),
      checkDesignApprovalsResponse,
    ));
  const query = new URLSearchParams({
    components: components.join(','),
    pages: pages.join(','),
    ...(interactions.length > 0 && { interactions: interactions.join(',') }),
  });
  await deletePath(`${path}?${query}`);
}

/** Approves components, Stylesheet pages and interactions, several in one action, or withdraws that. */
export function useApproveParts(project: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (asked: ApproveParts) => writeParts(project, asked),
    onSuccess: (_, { then }) => then?.(),
    onSettled: () => client.invalidateQueries({ queryKey: ['design-review', project] }),
  });
}

const newId = (prefix: 'c' | 'r') =>
  prefix + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

/** A new comment's id, and a reply's: one for each attempt to say something, kept while it is sent
    again, so that a try whose answer was lost does not add it twice. */
export const newDesignCommentId = () => newId('c');
export const newReplyId = () => newId('r');

/** Adds the comment. One already saved under its id by a try whose answer was lost, with other words,
    takes the words sent now as any edit of one's own comment does. */
async function addComment(comments: string, direction: string | undefined, request: DesignCommentRequest) {
  const at = inDirection(comments, direction);
  const saved = await write(at, await json('POST', request), checkDesignComment);
  if (saved.text === request.text) return saved;
  const path = inDirection(`${comments}/${saved.id}`, direction);
  return write(path, await json('PATCH', { text: request.text }), checkDesignComment);
}

interface Step {
  id: string;
  step: 'resolve' | 'reopen' | 'reply';
  /** A reply's words, or what is still wrong on reopening. */
  text?: string;
  /** A reply's own id. */
  reply?: string;
}

/** Resolves, reopens or replies. A reply saved before with other words is reworded to these. */
async function takeStep(comments: string, direction: string | undefined, { id, step, text, reply }: Step) {
  const saved = await write(
    inDirection(`${comments}/${id}/${step}`, direction),
    text === undefined
      ? { method: 'POST', csrf: await csrfToken() }
      : await json('POST', { text, ...(reply !== undefined && { id: reply }) }),
    checkDesignComment,
  );
  const had = reply === undefined ? undefined : saved.history?.find((s) => s.id === reply);
  if (!had || had.text === text) return saved;
  const path = inDirection(`${comments}/${id}/reply`, direction);
  return write(path, await json('PATCH', { kind: had.kind, at: had.at, text }), checkDesignComment);
}

/** What is written of comments; `onSettled` reads the review again. */
function useCommentWrites(project: string, direction: string | undefined, onSettled: () => Promise<void>) {
  const comments = `${pathOf(project)}/comments`;
  const add = useMutation({
    mutationFn: (request: DesignCommentRequest) => addComment(comments, direction, request),
    onSettled,
  });
  const move = useMutation({ mutationFn: (asked: Step) => takeStep(comments, direction, asked), onSettled });
  const edit = useMutation({
    mutationFn: async ({ id, text }: { id: string; text: string }) =>
      write(inDirection(`${comments}/${id}`, direction), await json('PATCH', { text }), checkDesignComment),
    onSettled,
  });
  const reword = useMutation({
    mutationFn: async ({ id, ...reply }: ReplyRef & { id: string; text: string }) =>
      write(inDirection(`${comments}/${id}/reply`, direction), await json('PATCH', reply), checkDesignComment),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deletePath(inDirection(`${comments}/${id}`, direction)),
    onSettled,
  });
  return { add, move, edit, reword, remove };
}

export function useReviewWrites(project: string, direction?: string) {
  const client = useQueryClient();
  const onSettled = () => {
    // A direction's comment counts come with the list of directions.
    if (direction !== undefined) void client.invalidateQueries({ queryKey: ['directions', project] });
    return client.invalidateQueries({ queryKey: ['design-review', project] });
  };
  const { add, move, edit, reword, remove } = useCommentWrites(project, direction, onSettled);
  const decide = useMutation({
    mutationFn: async ({ screen, state, request }: Decide) => {
      const path = `${pathOf(project)}/decisions/${screen}`;
      if (request === null) await deletePath(`${path}?state=${state}`);
      else await write(path, await json('PUT', request), checkDesignDecision);
    },
    onSuccess: (_, { then }) => then?.(),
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
  const all = [add, move, edit, reword, remove, decide, sort, unsort];
  const failure = all.find((m) => m.error)?.error ?? null;
  const error = unconfirmedWrite(failure)
    ? new Error('Could not confirm the change. Check the latest review before trying again.')
    : failure;
  const reset = () => all.forEach((m) => m.reset());
  return {
    add,
    move,
    edit,
    reword,
    remove,
    decide,
    sort,
    unsort,
    undo,
    error,
    reset,
    saving: all.some((m) => m.isPending),
  };
}
