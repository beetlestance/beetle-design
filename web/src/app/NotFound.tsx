import { Link, useLocation } from 'react-router-dom';
import { Chrome } from '../components/Chrome.js';

export function NotFound() {
  const { pathname } = useLocation();
  return (
    <Chrome>
      <main className="page narrow">
        <h1>No page at {pathname}</h1>
        <p className="lead">
          <Link to="/">Back to Home</Link>
        </p>
      </main>
    </Chrome>
  );
}
