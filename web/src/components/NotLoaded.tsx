/* A project of which nothing could be read: said in the middle of the page, with Retry. */
import { ApiError } from '../app/api.js';
import { Message } from './Message.js';

export function NotLoaded(props: { what: 'review' | 'design'; error: unknown; busy: boolean; onRetry: () => void }) {
  const { what, error, busy, onRetry } = props;
  return (
    <Message
      art="noload"
      role="alert"
      title={`The ${what} could not be loaded`}
      actions={
        <button type="button" className="btn" disabled={busy} onClick={onRetry}>
          {busy ? 'Retrying' : 'Retry'}
        </button>
      }
    >
      <p>{error instanceof ApiError ? error.message : 'Beetle Design is not answering.'}</p>
    </Message>
  );
}
