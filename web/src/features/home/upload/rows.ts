/* The rows of the floating uploads panel: this page's own upload, those the installation lists,
   and those that finished while the page watched them. */
import { useEffect, useRef, useState } from 'react';
import { checkUploadStatus } from '@beetle-design/contracts';
import { getJson } from '../../../app/api.js';
import { inProgress, type UploadItem } from '../useActivity.js';
import { ofBytes, uploadName } from './words.js';
import type { BundleUpload, UploadState } from './useBundleUpload.js';

export interface Row {
  key: string;
  /** The installation's id, once it has the upload. */
  id?: string | undefined;
  name: string;
  said: string;
  state: 'running' | 'done' | 'failed';
  progress?: { done: number; total: number } | undefined;
  /** The project a done upload opens. */
  open?: string | undefined;
  cancel?: (() => void) | undefined;
  retry?: (() => void) | undefined;
  /** A refused upload the installation keeps: it has a page of its own, and can be removed. */
  refused?: UploadItem | undefined;
}

const nameOf = (u: UploadItem) => (u.product ? `${u.product.name} · revision ${u.product.revision}` : uploadName(u));

type Running = Pick<Row, 'state' | 'said' | 'progress'>;

const sending = (sent: number, total: number): Running => ({
  state: 'running',
  said: `Uploading: ${ofBytes(sent, total)}`,
  progress: { done: sent, total },
});

const checking = (images: { checked: number; total: number } | undefined): Running =>
  images
    ? {
        state: 'running',
        said: `Checking images: ${images.checked.toLocaleString()} of ${images.total.toLocaleString()}`,
        progress: { done: images.checked, total: images.total },
      }
    : { state: 'running', said: 'Checking images' };

/** A row for an upload the installation lists. */
export function listedRow(u: UploadItem): Row {
  const base = { key: u.id, id: u.id, name: nameOf(u) };
  if (u.state === 'refused') return { ...base, state: 'failed', said: `Refused. ${u.reason ?? ''}`, refused: u };
  const at = u.state === 'checking' ? checking(u.images) : sending(u.bytes.received, u.bytes.total);
  return { ...base, ...at, said: u.reason ? `${at.said}. ${u.reason}` : at.said };
}

function ownState(
  state: Exclude<UploadState, { step: 'idle' }>,
  listed: UploadItem | undefined,
): Running | Row['state'] {
  switch (state.step) {
    case 'reading':
      return {
        state: 'running',
        said: `Reading: ${state.done.toLocaleString()} of ${state.total.toLocaleString()} files`,
        progress: { done: state.done, total: state.total },
      };
    case 'sending':
      return sending(state.sent, state.total);
    case 'checking':
      return checking(listed?.images);
    case 'published':
      return 'done';
    case 'failed':
      return 'failed';
  }
}

/** This page's own upload, with Cancel while it can still be stopped and Retry once it failed. */
export function ownRow(upload: BundleUpload, listed: readonly UploadItem[]): Row | undefined {
  const { state } = upload;
  if (state.step === 'idle') return undefined;
  const id = 'id' in state ? state.id : undefined;
  const found = listed.find((u) => u.id === id);
  const key = `own-${upload.turn}`;
  const name = found?.product || found?.project ? nameOf(found) : state.name;
  if (state.step === 'published') {
    const made = `${state.project.name} · revision ${state.revision}`;
    return { key, id, name: made, said: 'Uploaded', state: 'done', open: state.project.id };
  }
  if (state.step === 'failed') return { key, id, name, said: state.message, state: 'failed', retry: upload.retry };
  const cancel = state.step === 'checking' ? undefined : upload.cancel;
  return { key, id, name, cancel, ...(ownState(state, found) as Running) };
}

/** What became of an upload that left the list: published ones are kept as done rows. */
async function published(u: UploadItem): Promise<Row | undefined> {
  const status = await getJson(`/uploads/${u.id}`, checkUploadStatus);
  if (status.state !== 'sealed' || !status.project) return undefined;
  const revision = status.revision ? ` · revision ${status.revision.label}` : '';
  const name = `${status.project.name}${revision}`;
  return { key: u.id, id: u.id, name, said: 'Uploaded', state: 'done', open: status.project.id };
}

/** Uploads seen under way that the list no longer has. One removed or expired is left out. */
export function useFinished(uploads: readonly UploadItem[] | undefined): Row[] {
  const seen = useRef<readonly UploadItem[]>([]);
  const [done, setDone] = useState<Row[]>([]);
  useEffect(() => {
    if (!uploads) return;
    const gone = seen.current.filter((u) => !uploads.some((now) => now.id === u.id));
    seen.current = inProgress(uploads);
    for (const u of gone)
      void published(u).then(
        (row) => row && setDone((rows) => [...rows, row]),
        () => undefined,
      );
  }, [uploads]);
  return done;
}

const files = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'file' : 'files'}`;

/** "Uploading 1 file, 1 failed", "2 files uploaded". */
export function titleOf(rows: readonly Row[]): string {
  const count = (state: Row['state']) => rows.filter((row) => row.state === state).length;
  const [running, done, failed] = [count('running'), count('done'), count('failed')];
  const failures = failed > 0 ? `, ${failed} failed` : '';
  if (running > 0) return `Uploading ${files(running)}${failures}`;
  if (done > 0) return `${files(done)} uploaded${failures}`;
  return `${files(failed)} failed`;
}
