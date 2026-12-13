import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UploadStatus } from '@beetle-design/contracts';
import { ApiError } from '../../../app/api.js';
import { fileSource, readBundle } from './bundle.js';
import { sendBundle } from './send.js';
import { ZipRefusal } from './zip.js';

/** Where one browser upload is: the archive is read and hashed here, then sent, then checked. */
export type UploadState =
  | { step: 'idle' }
  | { step: 'reading'; name: string; done: number; total: number }
  | { step: 'sending'; name: string; sent: number; total: number }
  | { step: 'checking'; name: string }
  | { step: 'published'; name: string; project: { id: string; name: string }; revision: string }
  | { step: 'failed'; name: string; message: string };

export const busy = (state: UploadState) => ['reading', 'sending', 'checking'].includes(state.step);

/** A sentence for anything that stopped the upload; nothing is hidden or retried silently. */
function messageOf(error: unknown): string {
  if (error instanceof ZipRefusal || error instanceof ApiError) return error.message;
  return 'The upload stopped for an unexpected reason; try again.';
}

function settled(name: string, status: UploadStatus): UploadState {
  if (status.state === 'sealed' && status.project && status.revision)
    return { step: 'published', name, project: status.project, revision: status.revision.label };
  const reason = status.reason ?? 'The installation stopped checking this upload; upload it again.';
  return { step: 'failed', name, message: status.state === 'refused' ? `Refused. ${reason}` : reason };
}

/** Upload a bundle: one .zip at a time. Home's activity lists the upload once it has started. */
export function useBundleUpload() {
  const client = useQueryClient();
  const [state, setState] = useState<UploadState>({ step: 'idle' });
  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: ['activity'] });
    void client.invalidateQueries({ queryKey: ['projects'] });
  }, [client]);

  const start = useCallback(
    async (file: File) => {
      const name = file.name;
      setState({ step: 'reading', name, done: 0, total: 0 });
      try {
        const source = fileSource(file);
        const files = await readBundle(source, (done, total) => setState({ step: 'reading', name, done, total }));
        const status = await sendBundle(source, files, {
          started: refresh,
          sent: (sent, total) =>
            setState(sent === total ? { step: 'checking', name } : { step: 'sending', name, sent, total }),
        });
        setState(settled(name, status));
      } catch (error) {
        setState({ step: 'failed', name, message: messageOf(error) });
      } finally {
        refresh();
      }
    },
    [refresh],
  );
  return { state, start };
}

export type BundleUpload = ReturnType<typeof useBundleUpload>;
