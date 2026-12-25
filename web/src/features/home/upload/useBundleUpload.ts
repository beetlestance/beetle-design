import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UploadStatus } from '@beetle-design/contracts';
import { ApiError } from '../../../app/api.js';
import { fileSource, readBundle } from './bundle.js';
import { sendBundle } from './send.js';
import { notScreenshots, sniffArchive } from './sniff.js';
import { followUpload } from './staged.js';
import { useImportDialog } from './useImportDialog.js';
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

/** Upload screenshots: one .zip at a time. Its central directory says what it is: a bundle is read
    and sent from this page; Playwright output opens the import dialog; anything else is refused
    there, with nothing sent. Home's activity lists the upload once it has started. */
export function useBundleUpload(organisation?: string) {
  const client = useQueryClient();
  const [state, setState] = useState<UploadState>({ step: 'idle' });
  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: ['activity'] });
    void client.invalidateQueries({ queryKey: ['projects'] });
  }, [client]);

  /** An upload the installation already has (a published import): its checks, then the result. */
  const follow = useCallback(
    (name: string, uploadId: string) => {
      setState({ step: 'checking', name });
      refresh();
      followUpload(uploadId)
        .then((status) => setState(settled(name, status)))
        .catch((error: unknown) => setState({ step: 'failed', name, message: messageOf(error) }))
        .finally(refresh);
    },
    [refresh],
  );
  const dialog = useImportDialog(follow, organisation);

  const send = useCallback(
    async (file: File) => {
      const name = file.name;
      setState({ step: 'reading', name, done: 0, total: 0 });
      try {
        const source = fileSource(file);
        const files = await readBundle(source, (done, total) => setState({ step: 'reading', name, done, total }));
        const on = {
          started: refresh,
          sent: (sent: number, total: number) =>
            setState(sent === total ? { step: 'checking', name } : { step: 'sending', name, sent, total }),
        };
        const status = await sendBundle(source, files, on, organisation);
        setState(settled(name, status));
      } catch (error) {
        setState({ step: 'failed', name, message: messageOf(error) });
      } finally {
        refresh();
      }
    },
    [refresh, organisation],
  );

  const { open, refuse } = dialog;
  const start = useCallback(
    async (file: File) => {
      try {
        const kind = await sniffArchive(fileSource(file));
        if (kind === 'playwright') return open(file);
      } catch (error) {
        if (error instanceof ZipRefusal && error.message === notScreenshots) return refuse(file, error.message);
      }
      // A bundle, or an archive the reader refuses: the bundle path says why in the status line.
      await send(file);
    },
    [open, refuse, send],
  );
  return { state, start, dialog };
}

export type BundleUpload = ReturnType<typeof useBundleUpload>;
