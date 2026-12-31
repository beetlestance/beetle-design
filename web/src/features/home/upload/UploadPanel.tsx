/* Uploads, floating at the bottom right of whatever page is open: a title, a fold to that title,
   a close once nothing is running, and a row a file with what it needs: Cancel, Retry or Open.
   Styles: styles/uploads.css. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { useRemoveUpload } from '../useRemoveUpload.js';
import type { UploadItem } from '../useActivity.js';
import { titleOf, type Row } from './rows.js';

function Refused({ upload, name }: { upload: UploadItem; name: string }) {
  const { remove, removing, problem } = useRemoveUpload(upload);
  return (
    <>
      <Link className="btn ghost" to={`/uploads/${upload.id}`} aria-label={`Details of ${name}`}>
        Details
      </Link>
      <button type="button" className="btn ghost" aria-label={`Remove ${name}`} disabled={removing} onClick={remove}>
        {removing ? 'Removing' : 'Remove'}
      </button>
      {problem && (
        <span className="up-problem" role="alert">
          {problem}
        </span>
      )}
    </>
  );
}

function Actions({ row }: { row: Row }) {
  const { name, cancel, retry, open, refused } = row;
  return (
    <div className="up-acts">
      {cancel && (
        <button type="button" className="btn ghost" aria-label={`Cancel ${name}`} onClick={cancel}>
          Cancel
        </button>
      )}
      {retry && (
        <button type="button" className="btn ghost" aria-label={`Retry ${name}`} onClick={retry}>
          Retry
        </button>
      )}
      {open && (
        <Link className="btn ghost" to={`/projects/${encodeURIComponent(open)}/review`} aria-label={`Open ${name}`}>
          Open
        </Link>
      )}
      {refused && <Refused upload={refused} name={name} />}
    </div>
  );
}

function Line({ row }: { row: Row }) {
  const { done, total } = row.progress ?? { done: 0, total: 0 };
  return (
    <li className={`up-line is-${row.state}`}>
      <div className="up-name">
        <b>{row.name}</b>
        <span>{row.said}</span>
      </div>
      {row.progress && (
        <div
          className="up-prog"
          role="progressbar"
          aria-label={row.name}
          aria-valuenow={total > 0 ? Math.min(done, total) : undefined}
          aria-valuemax={total > 0 ? total : undefined}
          aria-valuetext={row.said}
        >
          <span style={{ width: `${total > 0 ? Math.min(100, (done / total) * 100) : 0}%` }} />
        </div>
      )}
      <Actions row={row} />
    </li>
  );
}

export function UploadPanel({ rows, onClose }: { rows: readonly Row[]; onClose: () => void }) {
  const [folded, setFolded] = useState(false);
  const title = titleOf(rows);
  const settled = rows.every((row) => row.state !== 'running');
  return (
    <section className={`up-panel${folded ? ' is-folded' : ''}`} aria-label="Uploads">
      <div className="up-head">
        <h2>
          <span role="status">{title}</span>
        </h2>
        <button
          type="button"
          className="icon-btn up-fold"
          aria-expanded={!folded}
          aria-label={folded ? 'Show the files' : 'Fold to the title'}
          {...tip(folded ? 'Show the files' : 'Fold to the title')}
          onClick={() => setFolded(!folded)}
        >
          <Icon name="down" />
        </button>
        {settled && (
          <button
            type="button"
            className="icon-btn panel-x"
            aria-label="Close the uploads"
            {...tip('Close')}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
      {!folded && (
        <ul>
          {rows.map((row) => (
            <Line key={row.key} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}
