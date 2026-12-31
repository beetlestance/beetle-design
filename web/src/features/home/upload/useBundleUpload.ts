import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UploadStatus } from '@beetle-design/contracts';
import { ApiError, deletePath, notFound } from '../../../app/api.js';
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
  | { step: 'failed'; name: string; id?: string | undefined; message: string; poll?: boolean };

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
  organisation: string | undefined;
  abort: AbortController;
}

/** A given-up upload is deleted at once, rather than left to expire. */
const discard = (id: string) => deletePath(`/activity/uploads/${id}?cancel=true`).catch(() => undefined);

interface Sent {
  job: Job;
  previous?: string | undefined;
  /** Ignored once the job is cancelled. */
  put: (state: UploadState) => void;
  refresh: () => void;
}

/** A lost seal response can mean the revision is already published. Only start over
    after the server confirms the old upload is gone or accepts its removal. */
async function recover(id: string) {
  try {
    const status = await followUpload(id);
    if (status.state === 'sealed') return status;
    await deletePath(`/activity/uploads/${id}?cancel=true`);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404 && error.code === 'upload_not_found')) throw error;
  }
  return undefined;
}

async function sendFile({ job, previous, put, refresh }: Sent): Promise<void> {
  const { file, abort, organisation } = job;
  const { name } = file;
  const { signal } = abort;
  let id = previous;
  try {
    if (id) {
      put({ step: 'checking', name, id });
      const published = await recover(id);
      if (published) return put(settled(name, published));
      id = undefined;
    }
    put({ step: 'reading', name, done: 0, total: 0 });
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
  const begin = useCallback((next?: Job) => {
    job.current = next;
    setTurn((n) => n + 1);
    setUnseen(true);
  }, []);
  const acknowledge = useCallback(() => setUnseen(false), []);
  return { state, setState, turn, unseen, job, begin, acknowledge };
}

/** A published import may only need another status read. Never re-submit the archive here. */
function usePublishedUpload(
  begin: () => void,
  setState: ReturnType<typeof useCurrent>['setState'],
  refresh: () => void,
) {
  const polling = useRef<string | undefined>(undefined);
  return useCallback(
    (name: string, uploadId: string) => {
      if (polling.current === uploadId) return;
      polling.current = uploadId;
      begin();
      setState({ step: 'checking', name, id: uploadId });
      refresh();
      const finish = (result: UploadState) =>
        setState((active) => (active.step === 'checking' && active.id === uploadId ? result : active));
      followUpload(uploadId)
        .then((status) => finish(settled(name, status)))
        .catch((error: unknown) =>
          finish({ step: 'failed', name, id: uploadId, message: messageOf(error), poll: !notFound(error) }),
        )
        .finally(() => {
          if (polling.current === uploadId) polling.current = undefined;
          refresh();
        });
    },
    [begin, refresh, setState],
  );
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

  const follow = usePublishedUpload(begin, setState, refresh);
  const dialog = useImportDialog(follow, organisation);

  const send = useCallback(
    async (file: File, destination: string | undefined, previous?: string) => {
      const mine = { file, organisation: destination, abort: new AbortController() };
      begin(mine);
      const put = (next: UploadState) => {
        if (job.current === mine && !mine.abort.signal.aborted) setState(next);
      };
      await sendFile({ job: mine, previous, put, refresh });
    },
    [begin, job, setState, refresh],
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
      await send(file, organisation);
    },
    [open, refuse, send, organisation],
  );

  /** Stops reading or sending; what the installation already has of it is deleted. */
  const cancel = useCallback(() => {
    job.current?.abort.abort();
    setState({ step: 'idle' });
  }, [job, setState]);

  /** Keep the destination even if the person switched organisations. A second click
      on the same row cannot start another send once begin has replaced the job. */
  const failed = state.step === 'failed' ? job.current : undefined;
  const resend =
    failed && state.step === 'failed'
      ? () => {
          if (job.current === failed) void send(failed.file, failed.organisation, state.id);
        }
      : undefined;
  const retry =
    state.step === 'failed' && state.poll && state.id
      ? () => {
          if (state.id) follow(state.name, state.id);
        }
      : resend;
  return { state, turn, unseen, start, cancel, retry, acknowledge, dialog };
}

export type BundleUpload = ReturnType<typeof useBundleUpload>;
