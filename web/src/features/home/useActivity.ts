import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkActivityResponse, type ActivityResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';

export type UploadItem = ActivityResponse['uploads'][number];

/** Uploads still arriving or being checked. */
export const inProgress = (uploads: readonly UploadItem[] = []) => uploads.filter((u) => u.state !== 'refused');

const OFTEN_MS = 2_000;
const SELDOM_MS = 60_000;
/** An upload that has not moved for this long is asked about seldom: nothing may ever move it. */
const STILL_MS = 3 * 60_000;

/** How far the uploads under way have come: it changes when any of them moves. */
const progressOf = (uploads: readonly UploadItem[] | undefined) =>
  inProgress(uploads)
    .map((u) => [u.id, u.state, u.files.received, u.bytes.received, u.images?.checked].join(' '))
    .join();

/** Who is waiting for the list: `own`, this tab's running upload, or `home`, the person on Home.
    Without either the list is read but never asked again on a timer. */
export type Waiting = 'own' | 'home' | undefined;

/** The owner's uploads. Not asked for a Viewer (`enabled` false): they are the owner's, and the
    installation refuses them to a Viewer. */
export function useActivity(enabled = true, waiting?: Waiting) {
  const moved = useRef({ progress: '', at: 0 });
  return useQuery({
    queryKey: ['activity'],
    enabled,
    queryFn: () => getJson('/activity', checkActivityResponse),
    refetchInterval: (query) => {
      if (waiting === 'own') return OFTEN_MS;
      const progress = progressOf(query.state.data?.uploads);
      if (waiting === undefined || progress === '') return false;
      if (progress !== moved.current.progress) moved.current = { progress, at: Date.now() };
      return Date.now() - moved.current.at < STILL_MS ? OFTEN_MS : SELDOM_MS;
    },
  });
}
