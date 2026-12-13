import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { checkReviewFile, type ReviewFile } from '@beetle-design/contracts';
import { ApiError, getTagged, putTagged, type Tagged } from '../../app/api.js';
import type { ReviewEdit } from './reviewEdits.js';

/** One review per project (decision 016), read and written through the revision on screen. */
const reviewPath = (project: string, revision: string) =>
  `/projects/${encodeURIComponent(project)}/revisions/${encodeURIComponent(revision)}/review.json`;
const reviewKey = (project: string) => ['review', project] as const;

export function useReviewFile(project: string, revision: string) {
  return useQuery({
    queryKey: reviewKey(project),
    queryFn: () => getTagged(reviewPath(project, revision), checkReviewFile),
    // An agent may push fixes at any time; ask again when the window regains focus.
    staleTime: 5_000,
  });
}

/** What the last save said, for the live region: a sentence and, when refused, each problem. */
export interface SaveNote {
  tone: 'ok' | 'fail';
  text: string;
  problems?: string[] | undefined;
}

/** The installation's 422 message names up to five problems as sentences; list them one each. */
export const sentences = (message: string) => message.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);

const FAILURES: Record<string, string> = {
  review_changed: 'The review changed again while saving, so nothing was saved. Try once more.',
  precondition_required: 'The save was sent without the review version, so it was refused. Reload and try again.',
  csrf_invalid: 'The session check failed, so nothing was saved. Reload the page and try again.',
  unreachable: 'Beetle Design is not answering, so nothing was saved. Your text is kept; try again.',
};

export function noteOf(error: unknown): SaveNote {
  if (!(error instanceof ApiError)) return { tone: 'fail', text: 'Nothing was saved.' };
  if (error.code === 'review_refused')
    return { tone: 'fail', text: 'The installation refused the change:', problems: sentences(error.message) };
  if (error.code === 'edit_stale')
    return { tone: 'fail', text: `The review changed while you were working. ${error.message} Nothing was saved.` };
  return { tone: 'fail', text: FAILURES[error.code] ?? `Nothing was saved: ${error.message}` };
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
  let base = client.getQueryData<Tagged<ReviewFile>>(reviewKey(project)) ?? (await load());
  for (let attempt = 0; ; attempt++) {
    const next = edit(base.value);
    if (!next.ok) throw new ApiError('edit_stale', next.reason);
    try {
      return await putTagged(path, next.file, base.etag, checkReviewFile);
    } catch (error) {
      if (attempt > 0 || !(error instanceof ApiError) || error.code !== 'review_changed') throw error;
      base = await load();
      client.setQueryData(reviewKey(project), base);
    }
  }
}

/** Saves one edit at a time; the answer becomes the page's copy, and `note` says what happened. */
export function useSaveReview(project: string, revision: string) {
  const client = useQueryClient();
  const [note, setNote] = useState<SaveNote>();
  const mutation = useMutation({
    mutationFn: ({ edit }: { edit: ReviewEdit; done: string }) => commit(client, project, revision, edit),
    onMutate: () => setNote(undefined),
    onSuccess: (saved, { done }) => {
      client.setQueryData(reviewKey(project), saved);
      setNote({ tone: 'ok', text: done });
    },
    onError: (error) => setNote(noteOf(error)),
  });
  /** Resolves true when saved; a failure is in `note`, never thrown at the caller. */
  const save = (edit: ReviewEdit, done: string) =>
    mutation.mutateAsync({ edit, done }).then(
      () => true,
      () => false,
    );
  return { save, saving: mutation.isPending, note, clearNote: () => setNote(undefined) };
}
