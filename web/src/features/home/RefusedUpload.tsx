import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../app/api.js';
import { Chrome } from '../../components/Chrome.js';
import { useDelayed } from '../../components/useDelayed.js';
import { useActivity, type UploadItem } from './useActivity.js';
import { useRemoveUpload } from './UploadRow.js';
import { when } from './when.js';

/** The project the upload names: the manifest's product and revision once read, else the id asked for. */
function projectOf(upload: UploadItem): string {
  if (upload.product) return `${upload.product.name}, revision ${upload.product.revision}`;
  return upload.project ?? 'Not named: the manifest could not be read';
}

/** What the installation recorded about the refusal; it says why in one reason, so nothing is
    split into fields it did not send. */
function Facts({ upload }: { upload: UploadItem }) {
  const parts = (upload.reason ?? 'No reason was recorded.').split('; ');
  return (
    <dl>
      <dt>Project</dt>
      <dd>{projectOf(upload)}</dd>
      <dt>Started</dt>
      <dd>
        <time dateTime={upload.createdAt}>{when.format(new Date(upload.createdAt))}</time>
      </dd>
      <dt>Reason</dt>
      {parts.map((part, index) => (
        <dd key={index}>{part}</dd>
      ))}
    </dl>
  );
}

function Refused({ upload }: { upload: UploadItem }) {
  const navigate = useNavigate();
  const remove = useRemoveUpload(upload, () => void navigate('/'));
  const problem = remove.error instanceof ApiError ? remove.error.message : remove.error ? 'Removing failed.' : '';
  return (
    <>
      <h1>This bundle was refused</h1>
      <p className="lead">Nothing from it is shown: a bundle over a limit is refused whole, not shown in part.</p>
      <Facts upload={upload} />
      <p className="quiet">Fix what the reason names in the bundle, then push or upload it again.</p>
      <div className="row-btns">
        <Link className="btn" to="/">
          Back to projects
        </Link>
        <button type="button" className="btn ghost" disabled={remove.isPending} onClick={() => remove.mutate()}>
          {remove.isPending ? 'Removing' : 'Remove this upload'}
        </button>
      </div>
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

/** One upload that is not listed or not refused: say so, and lead back. */
function Gone({ text }: { text: string }) {
  return (
    <>
      <h1>{text}</h1>
      <p className="lead">
        <Link to="/">Back to projects</Link>
      </p>
    </>
  );
}

/** A refused upload's own page, opened by Details on Home's Uploads row. */
export function RefusedUpload() {
  const { upload: id = '' } = useParams();
  const activity = useActivity();
  const slow = useDelayed(activity.isPending);
  const upload = activity.data?.uploads.find((u) => u.id === id);
  let body;
  if (activity.isPending) body = slow ? <p role="status">Opening the upload</p> : null;
  else if (activity.isError) body = <Gone text="Beetle Design is not answering" />;
  else if (!upload) body = <Gone text="This upload is no longer listed" />;
  else if (upload.state !== 'refused') body = <Gone text="This upload was not refused" />;
  else body = <Refused upload={upload} />;
  return (
    <Chrome>
      <main className="page refused">{body}</main>
    </Chrome>
  );
}
