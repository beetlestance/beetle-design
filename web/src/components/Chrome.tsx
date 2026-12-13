import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PanesMark } from './PanesMark.js';

/** Floating chrome shared by every page: the mark and name at the top left, and a link to the
    user docs at the top right. The docs are static pages served by Nginx, so a plain link. */
export function Chrome({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="chrome">
        <Link to="/" className="brand pill">
          <PanesMark />
          <span>Beetle Design</span>
        </Link>
        <a href="/docs/" className="docs-link">
          Docs
        </a>
      </header>
      {children}
    </>
  );
}
