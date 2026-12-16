import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AccountButton } from './Account.js';
import { HoverLabel } from './HoverLabel.js';
import { PanesMark } from './PanesMark.js';
import { ThemeButton } from './Theme.js';

/** Floating chrome shared by every page outside a project: the mark and name at the top left,
    and at the top right a pill with the user docs and the theme. The docs are static pages
    served by Nginx, so a plain link. With `account`, the pill starts with the account (Home
    and the Installation page; decision 022). */
export function Chrome({ children, account = false }: { children: ReactNode; account?: boolean }) {
  return (
    <>
      <header className="chrome">
        <Link to="/" className="brand pill">
          <PanesMark />
          <span>Beetle Design</span>
        </Link>
        <div className="chrome-tools">
          {account && <AccountButton />}
          <a href="/docs/" className="docs-link">
            Docs
          </a>
          <ThemeButton />
        </div>
      </header>
      {children}
      <HoverLabel />
    </>
  );
}
