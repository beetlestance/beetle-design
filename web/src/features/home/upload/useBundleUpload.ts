import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UploadStatus } from '@beetle-design/contracts';
import { ApiError, deletePath } from '../../../app/api.js';
import { fileSource, readBundle } from './bundle.js';
import { sendBundle } from './send.js';
import { notScreenshots, sniffArchive } from './sniff.js';
import { followUpload } from './staged.js';
import { useImportDialog } from './useImportDialog.js';
import { ZipRefusal } from './zip.js';

/** Where one browser upload is: the archive is read and hashed here, then sent, then checked.
    `id` is the installation's, once it has the upload. */
export type UploadState =
  | { step: 'idle' }
  | { step: 'reading'; name: string; done: number; total: number }
  | { step: 'sending'; name: string; id: string; sent: number; total: number }
  | { step: 'checking'; name: string; id: string }
  | { step: 'published'; name: string; id: string; project: { id: string; name: string }; revision: string }
  | { step: 'failed'; name: string; id?: string | undefined; message: string };

export const busy = (state: UploadState) => ['reading', 'sending', 'checking'].includes(state.step);

/** A sentence for anything that stopped the upload; nothing is hidden or retried silently. */
function messageOf(error: unknown): string {
  if (error instanceof ZipRefusal || error instanceof ApiError) return error.message;
  return 'The upload stopped for an unexpected reason; try again.';
}

function settled(name: string, status: UploadStatus): UploadState {
  const { id } = status;
  if (status.state === 'sealed' && status.project && status.revision)
    return { step: 'published', name, id, project: status.project, revision: status.revision.label };
  const reason = status.reason ?? 'The installation stopped checking this upload; upload it again.';
  return { step: 'failed', name, id, message: status.state === 'refused' ? `Refused. ${reason}` : reason };
}

/** One upload's way through this page: what it sends and how it is stopped. */
interface Job {
  file: File;
  abort: AbortController;
}

/** A given-up upload is deleted at once, rather than left to expire. */
const discard = (id: string) => deletePath(`/activity/uploads/${id}?cancel=true`).catch(() => undefined);

interface Sent {
  job: Job;
  organisation: string | undefined;
  /** Ignored once the job is cancelled. */
  put: (state: UploadState) => void;
  refresh: () => void;
}

async function sendFile({ job, organisation, put, refresh }: Sent): Promise<void> {
  const { file, abort } = job;
  const { name } = file;
  const { signal } = abort;
  let id: string | undefined;
  put({ step: 'reading', name, done: 0, total: 0 });
  try {
    const source = fileSource(file);
    const files = await readBundle(source, (done, total) => {
      signal.throwIfAborted();
      put({ step: 'reading', name, done, total });
    });
    const on = {
      signal,
      started: (made: string) => {
        id = made;
        refresh();
      },
      sent: (sent: number, total: number) => {
        const at = { name, id: id as string };
        put(sent === total ? { step: 'checking', ...at } : { step: 'sending', ...at, sent, total });
      },
    };
    put(settled(name, await sendBundle(source, files, on, organisation)));
  } catch (error) {
    if (!signal.aborted) put({ step: 'failed', name, id, message: messageOf(error) });
    else if (id) await discard(id);
  } finally {
    refresh();
  }
}

/** The upload under way or last done. `turn` tells one from the next; `unseen` until what became
    of it has been closed where it was shown. */
function useCurrent() {
  const [state, setState] = useState<UploadState>({ step: 'idle' });
  const [turn, setTurn] = useState(0);
  const [unseen, setUnseen] = useState(false);
  const job = useRef<Job | undefined>(undefined);
  /** A new upload takes the place of the last. */
  const begin = useCallback((file?: File) => {
    const next = file && { file, abort: new AbortController() };
    job.current = next;
    setTurn((n) => n + 1);
    setUnseen(true);
    return next;
  }, []);
  const acknowledge = useCallback(() => setUnseen(false), []);
  return { state, setState, turn, unseen, job, begin, acknowledge };
}

/** Upload screenshots: one .zip at a time. Its central directory says what it is: a bundle is read
    and sent from this page; Playwright output opens the import dialog; anything else is refused
    there, with nothing sent. It is held above the pages, so it goes on while the person moves. */
export function useBundleUpload(organisation?: string) {
  const client = useQueryClient();
  const { state, setState, turn, unseen, job, begin, acknowledge } = useCurrent();
  const refresh = useCallback(() => {
    void client.invalidateQueries({ queryKey: ['activity'] });
    void client.invalidateQueries({ queryKey: ['projects'] });
  }, [client]);

  /** An upload the installation already has (a published import): its checks, then the result. */
  const follow = useCallback(
    (name: string, uploadId: string) => {
      begin();
      setState({ step: 'checking', name, id: uploadId });
      refresh();
      followUpload(uploadId)
        .then((status) => setState(settled(name, status)))
        .catch((error: unknown) => setState({ step: 'failed', name, id: uploadId, message: messageOf(error) }))
        .finally(refresh);
    },
    [begin, refresh, setState],
  );
  const dialog = useImportDialog(follow, organisation);

  const send = useCallback(
    async (file: File) => {
      const mine = begin(file) as Job;
      const put = (next: UploadState) => {
        if (job.current === mine && !mine.abort.signal.aborted) setState(next);
      };
      await sendFile({ job: mine, organisation, put, refresh });
    },
    [begin, job, setState, refresh, organisation],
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

  /** Stops reading or sending; what the installation already has of it is deleted. */
  const cancel = useCallback(() => {
    job.current?.abort.abort();
    setState({ step: 'idle' });
  }, [job, setState]);

  /** Sends the same file again, without the refused record of the last try. */
  const retry = async () => {
    const file = job.current?.file;
    if (!file) return;
    if (state.step === 'failed' && state.id) await discard(state.id);
    await start(file);
  };
  const retries = state.step === 'failed' && job.current !== undefined;
  return { state, turn, unseen, start, cancel, retry: retries ? retry : undefined, acknowledge, dialog };
}

export type BundleUpload = ReturnType<typeof useBundleUpload>;
