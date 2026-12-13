import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PanesMark } from './PanesMark.js';

/** Floating chrome shared by every page: the mark and name at the top left. */
export function Chrome({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="chrome">
        <Link to="/" className="brand pill">
          <PanesMark />
          <span>Beetle Design</span>
        </Link>
      </header>
      {children}
    </>
  );
}
