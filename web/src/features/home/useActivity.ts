import { useQuery } from '@tanstack/react-query';
import { checkActivityResponse, type ActivityResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';

export type UploadItem = ActivityResponse['uploads'][number];

/** Uploads still arriving or being checked; while there are any, Home asks again every 2 s. */
export const inProgress = (uploads: readonly UploadItem[] = []) => uploads.filter((u) => u.state !== 'refused');

export function useActivity() {
  return useQuery({
    queryKey: ['activity'],
    queryFn: () => getJson('/activity', checkActivityResponse),
    refetchInterval: (query) => (inProgress(query.state.data?.uploads).length > 0 ? 2_000 : false),
  });
}
