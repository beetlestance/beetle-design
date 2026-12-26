import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../app/api.js';
import { Chrome } from '../../components/Chrome.js';
import { Message } from '../../components/Message.js';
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
    <Message
      level={1}
      title="This bundle was refused"
      actions={
        <>
          <Link className="btn" to="/">
            Back to projects
          </Link>
          <button type="button" className="btn ghost" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? 'Removing' : 'Remove this upload'}
          </button>
        </>
      }
    >
      <p>Nothing from it is shown: a bundle over a limit is refused whole, not shown in part.</p>
      <Facts upload={upload} />
      <p>Fix what the reason names, then push the bundle again.</p>
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
    </Message>
  );
}

/** One upload that is not listed or not refused, or no answer: say so, and lead back. */
function Gone({ text, art = 'notfound' }: { text: string; art?: 'notfound' | 'noload' }) {
  return (
    <Message
      art={art}
      level={1}
      title={text}
      actions={
        <Link className="btn" to="/">
          Back to projects
        </Link>
      }
    />
  );
}

/** A refused upload's own page, opened by Details on Home's Uploads row. */
export function RefusedUpload() {
  const { upload: id = '' } = useParams();
  const activity = useActivity();
  const slow = useDelayed(activity.isPending);
  const upload = activity.data?.uploads.find((u) => u.id === id);
  let body;
  if (activity.isPending) body = slow ? <Message role="status">Opening the upload</Message> : null;
  else if (activity.isError) body = <Gone text="Beetle Design is not answering" art="noload" />;
  else if (!upload) body = <Gone text="This upload is no longer listed" />;
  else if (upload.state !== 'refused') body = <Gone text="This upload was not refused" />;
  else body = <Refused upload={upload} />;
  return (
    <Chrome>
      <main className="page">{body}</main>
    </Chrome>
  );
}
