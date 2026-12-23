import { Link } from 'react-router-dom';

export function PushWays({ heading: H = 'h2' }: { heading?: 'h2' | 'h3' }) {
  return (
    <div className="way">
      <H>Push from a project</H>
      <p>Send a bundle from a project, CI or another integration with an access token that may upload.</p>
      <p>
        <a href="/docs/start/first-import/">Import a .zip with one request</a> or use the{' '}
        <a href="/docs/reference/api/#upload-protocol">Upload API</a>.
      </p>
      <Link className="btn ghost" to="/installation?tab=tokens">
        Create a token
      </Link>
    </div>
  );
}
