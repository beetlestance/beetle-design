import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, deletePath } from '../../app/api.js';
import type { UploadItem } from './useActivity.js';

/** Removes a refused upload; `onDone` runs once it is gone. */
export function useRemoveUpload(upload: UploadItem, onDone?: () => void) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deletePath(`/activity/uploads/${upload.id}`),
    onSuccess: () => onDone?.(),
    onSettled: () => client.invalidateQueries({ queryKey: ['activity'] }),
  });
  const problem = remove.error instanceof ApiError ? remove.error.message : remove.error ? 'Removing failed.' : '';
  return { remove: () => remove.mutate(), removing: remove.isPending, problem };
}
