import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { checkReviewFile, type ReviewFile } from '@beetle-design/contracts';
import { ApiError, getChanged, getTagged, putTagged, unconfirmedWrite, type Tagged } from '../../app/api.js';
import type { ReviewEdit } from './reviewEdits.js';

/** One review per project (decision 016), read and written through the revision on screen. */
const reviewPath = (project: string, revision: string) =>
  `/projects/${encodeURIComponent(project)}/revisions/${encodeURIComponent(revision)}/review.json`;
/* What holds depends on the revision asked through, so each revision has its own copy. */
const reviewKey = (project: string, revision: string) => ['review', project, revision] as const;

/** How often a copy with an approval still being compared is read again. */
const COMPARING_MS = 5_000;
const comparing = (file: ReviewFile | undefined) =>
  Object.values(file?.lapsed ?? {}).some((lapse) => lapse.reason === 'comparing');

export function useReviewFile(project: string, revision: string) {
  return useQuery({
    queryKey: reviewKey(project, revision),
    // The review's version does not move when a comparison ends, so the copy is read whole.
    refetchInterval: (query) => (comparing(query.state.data?.value) ? COMPARING_MS : false),
    queryFn: () => getTagged(reviewPath(project, revision), checkReviewFile),
    staleTime: 5_000,
    // An agent may change the review at any time. Review watches for that and says so
    // (`useReviewChanged`) instead of swapping the copy on screen when the window regains focus.
    refetchOnWindowFocus: false,
  });
}

/** How often Review asks whether the review changed, while the page is visible. */
export const WATCH_MS = 30_000;

/** The installation's copy of the review when it differs from the copy on screen: read when the
    window regains focus and every 30 s while the page is visible. A copy read before the page's
    own last read or save does not count. */
export function useReviewChanged(
  project: string,
  revision: string,
  shown: { data: Tagged<ReviewFile> | undefined; dataUpdatedAt: number },
): ReviewFile | undefined {
  const [seen, setSeen] = useState<{ file: Tagged<ReviewFile>; at: number }>();
  const held = useRef<string>(undefined);
  const etag = shown.data?.etag;
  useEffect(() => {
    held.current = etag;
  }, [etag]);
  useEffect(() => {
    let stopped = false;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      const at = Date.now();
      getChanged(reviewPath(project, revision), checkReviewFile, held.current).then(
        (file) => file && !stopped && setSeen({ file, at }),
        () => undefined,
      );
    };
    const timer = setInterval(look, WATCH_MS);
    window.addEventListener('focus', look);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('focus', look);
    };
  }, [project, revision]);
  const changed = seen && shown.data && seen.at > shown.dataUpdatedAt && seen.file.etag !== shown.data.etag;
  return changed ? seen.file.value : undefined;
}

/** Comments the newer copy marks fixed that the copy on screen does not. */
export function newlyFixed(shown: ReviewFile, newer: ReviewFile): number {
  const before = new Set(
    Object.values(shown.cases).flatMap((entry) => entry.comments.filter((c) => c.status === 'fixed').map((c) => c.id)),
  );
  return Object.values(newer.cases).reduce(
    (n, entry) => n + entry.comments.filter((c) => c.status === 'fixed' && !before.has(c.id)).length,
    0,
  );
}

/** One change to save: the edit, the sentence said when it is saved, and for a failure what was
    not saved and what that leaves. `retry` offers Try again (not for a comment: its popover keeps
    the text and its own Send). */
export interface SaveJob {
  edit: ReviewEdit;
  done: string;
  what: string;
  after: string;
  retry?: boolean;
  /** The control's own state says it: the sentence is for screen readers alone. */
  quiet?: boolean;
}

/** What the last save said: a sentence and, when refused, each problem; Try again when it may help. */
export interface SaveNote {
  tone: 'ok' | 'fail';
  text: string;
  problems?: string[] | undefined;
  retry?: boolean;
  quiet?: boolean | undefined;
}

/** The installation's 422 message names up to five problems as sentences; list them one each. */
export const sentences = (message: string) => message.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);

/** Why a save failed, as a clause after "… was not saved:". */
const FAILURES: Record<string, string> = {
  review_changed: 'the review changed again while saving',
  precondition_required: 'it was sent without the review version; reload the page',
  csrf_invalid: 'the session check failed; reload the page',
};

export function noteOf(error: unknown, job: Pick<SaveJob, 'what' | 'after' | 'retry'>): SaveNote {
  const { what, after } = job;
  const retry = job.retry === true;
  if (!(error instanceof ApiError)) return { tone: 'fail', text: `${what} was not saved. ${after}`, retry };
  if (unconfirmedWrite(error))
    return { tone: 'fail', text: 'Could not confirm the save. Check the review before trying again.', retry };
  if (error.code === 'review_refused')
    return {
      tone: 'fail',
      text: `${what} was not saved: the installation refused it.`,
      problems: sentences(error.message),
    };
  if (error.code === 'edit_stale')
    return { tone: 'fail', text: `${what} was not saved: the review changed while you were working. ${error.message}` };
  const why = FAILURES[error.code];
  return {
    tone: 'fail',
    text: why ? `${what} was not saved: ${why}. ${after}` : `${what} was not saved. ${error.message} ${after}`,
    retry,
  };
}

/** Applies `edit` to the copy the page has and writes it with that copy's `If-Match`. If someone
    else wrote first (409), it reads the review again and applies the same edit to it once more. */
async function commit(
  client: QueryClient,
  project: string,
  revision: string,
  edit: ReviewEdit,
): Promise<Tagged<ReviewFile>> {
  const path = reviewPath(project, revision);
  const load = () => getTagged(path, checkReviewFile);
  let base = client.getQueryData<Tagged<ReviewFile>>(reviewKey(project, revision)) ?? (await load());
  for (let attempt = 0; ; attempt++) {
    const next = edit(base.value);
    if (!next.ok) throw new ApiError('edit_stale', next.reason);
    if (next.file === base.value) {
      if (attempt > 0) return base;
      base = await load();
      client.setQueryData(reviewKey(project, revision), base);
      continue;
    }
    try {
      // The response also carries derived statuses, lapses and the directory. Only the stored
      // review belongs in the bounded PUT body.
      const { version, product, cases } = next.file;
      return await putTagged(path, { version, product, cases }, base.etag, checkReviewFile);
    } catch (error) {
      if (attempt > 0 || !(error instanceof ApiError) || error.code !== 'review_changed') throw error;
      base = await load();
      client.setQueryData(reviewKey(project, revision), base);
    }
  }
}

/** How long a saved change's sentence stays; a failure stays until it is dismissed or retried. */
export const SAVED_MS = 6_000;

/** Saves one edit at a time; the answer becomes the page's copy, and `note` says what happened. */
export function useSaveReview(project: string, revision: string) {
  const client = useQueryClient();
  const [note, setNote] = useState<SaveNote>();
  useEffect(() => {
    if (note?.tone !== 'ok') return;
    const timer = setTimeout(() => setNote(undefined), SAVED_MS);
    return () => clearTimeout(timer);
  }, [note]);
  const mutation = useMutation({
    // One at a time and in the order pressed: each edit is applied to what the one before saved.
    scope: { id: `review:${project}` },
    mutationFn: (job: SaveJob) => commit(client, project, revision, job.edit),
    onMutate: () => setNote(undefined),
    onSuccess: (saved, { done, quiet }) => {
      client.setQueryData(reviewKey(project, revision), saved);
      setNote({ tone: 'ok', text: done, quiet });
    },
    onError: (error, job) => {
      setNote(noteOf(error, job));
      if (unconfirmedWrite(error)) void client.invalidateQueries({ queryKey: reviewKey(project, revision) });
    },
  });
  /** Resolves true when saved; a failure is in `note`, never thrown at the caller. */
  const save = (job: SaveJob) =>
    mutation.mutateAsync(job).then(
      () => true,
      () => false,
    );
  const failed = mutation.variables;
  /** Sends the failed change again. */
  const retry = () => {
    if (failed) void save(failed);
  };
  return { save, retry, saving: mutation.isPending, note, clearNote: () => setNote(undefined) };
}
