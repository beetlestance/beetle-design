import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, deletePath } from '../../app/api.js';
import type { UploadItem } from './useActivity.js';
import { when } from './when.js';

/** "41 of 72 MB": both numbers in the unit the total needs, never a percentage. */
export function ofBytes(received: number, total: number): string {
  const [unit, size] = total >= 1e9 ? ['GB', 1e9] : total >= 1e6 ? ['MB', 1e6] : ['KB', 1e3];
  const format = (n: number) => (n / size).toLocaleString(undefined, { maximumFractionDigits: n / size < 10 ? 1 : 0 });
  return `${format(received)} of ${format(total)} ${unit}`;
}

export const uploadName = (u: UploadItem) => u.product?.name ?? u.project ?? 'Unnamed upload';

/** A thin bar of how far the upload got: bytes while it arrives, images while they are checked. */
function Bar({ done, total }: { done: number; total: number }) {
  return (
    <div className="pb" aria-hidden="true">
      {done > 0 && <span className="pb-load" style={{ flexGrow: done }} />}
      {total > done && <span className="pb-none" style={{ flexGrow: total - done }} />}
    </div>
  );
}

function Progress({ upload }: { upload: UploadItem }) {
  const { files, bytes, images } = upload;
  if (upload.state === 'checking' && images)
    return (
      <>
        <Bar done={images.checked} total={images.total} />
        <span>
          Checking images and making thumbnails: {images.checked.toLocaleString()} of {images.total.toLocaleString()}
        </span>
      </>
    );
  return (
    <>
      <Bar done={bytes.received} total={bytes.total} />
      <span className="hp-nums">
        <span>
          Uploading: {ofBytes(bytes.received, bytes.total)}, {files.received.toLocaleString()} of{' '}
          {files.total.toLocaleString()} files
        </span>
        <span className="quiet">Thumbnails are made when the upload is sealed</span>
      </span>
    </>
  );
}

/** The refusal's reason, one sentence or clause per line. */
function Reasons({ id, reason }: { id: string; reason: string }) {
  return (
    <ul id={id} className="up-reasons">
      {reason.split('; ').map((part, index) => (
        <li key={index}>{part}</li>
      ))}
    </ul>
  );
}

function useRemove(upload: UploadItem) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => deletePath(`/activity/uploads/${upload.id}`),
    onSettled: () => client.invalidateQueries({ queryKey: ['activity'] }),
  });
}

function Status({ upload, detailsId, open }: { upload: UploadItem; detailsId: string; open: boolean }) {
  if (upload.state === 'refused')
    return (
      <div className="hp-error">
        <b>Refused.</b> {open ? null : upload.reason}
        {open && upload.reason && <Reasons id={detailsId} reason={upload.reason} />}
      </div>
    );
  return (
    <>
      <Progress upload={upload} />
      {upload.reason && <span className="is-warn">{upload.reason}</span>}
    </>
  );
}

/* No thumbnails until the upload is sealed: three plain slots. */
const noThumbs = (
  <div className="hp-thumbs">
    {[0, 1, 2].map((slot) => (
      <span key={slot} className="hp-thumb" />
    ))}
  </div>
);

/** One upload that is not a revision yet, laid out as a project row: progress while it arrives or
    is checked; a refused one keeps its reason, with Details and Remove. An open one that nobody finishes expires after 24 hours. */
export function UploadRow({ upload }: { upload: UploadItem }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const remove = useRemove(upload);
  const name = uploadName(upload);
  const problem = remove.error instanceof ApiError ? remove.error.message : remove.error ? 'Removing failed.' : '';
  const refused = upload.state === 'refused';
  return (
    <li className={`hp-row up-row is-${upload.state}`}>
      {noThumbs}
      <div className="hp-body">
        <div className="hp-name">{name}</div>
        <div className="hp-meta">
          {upload.product ? `Revision ${upload.product.revision} · started ` : 'Started '}
          <time dateTime={upload.createdAt}>{when.format(new Date(upload.createdAt))}</time>
        </div>
      </div>
      <div className="hp-status">
        <Status upload={upload} detailsId={detailsId} open={open} />
        {refused && (
          <div className="hp-nums">
            <button
              type="button"
              className="btn ghost"
              aria-expanded={open}
              aria-controls={open ? detailsId : undefined}
              onClick={() => setOpen(!open)}
            >
              Details
            </button>
            <button
              type="button"
              className="btn ghost"
              aria-label={`Remove ${name}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? 'Removing' : 'Remove'}
            </button>
          </div>
        )}
        {problem && (
          <p className="up-problem" role="alert">
            {problem}
          </p>
        )}
      </div>
      <span />
    </li>
  );
}
