import { Link, useLocation } from 'react-router-dom';
import { Chrome } from '../components/Chrome.js';
import { Message } from '../components/Message.js';

export function NotFound() {
  const { pathname } = useLocation();
  return (
    <Chrome docs={false}>
      <main className="page">
        <Message
          art="notfound"
          level={1}
          title={`No page at ${pathname}`}
          actions={
            <Link className="btn" to="/">
              Back to Home
            </Link>
          }
        />
      </main>
    </Chrome>
  );
}
