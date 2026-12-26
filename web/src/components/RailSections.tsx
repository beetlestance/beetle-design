/* Folding sections of a side panel, in a fixed order, one of them open: those after it stand at the
   bottom, those before it at the top, and only the open one's list scrolls. Styles:
   styles/tree.css. */
import type { ReactNode } from 'react';
import { Icon } from './Icon.js';

export interface RailSection {
  id: string;
  name: ReactNode;
  count: number;
  /** At the end of its heading while it is open. */
  action?: ReactNode;
  /** And while it is folded. */
  folded?: ReactNode;
  /** What it shows while open. */
  children: ReactNode;
}

function Section({ section, open, onOpen }: { section: RailSection; open: boolean; onOpen: () => void }) {
  const { name, count, action, folded, children } = section;
  return (
    <section className={open ? 'st-sec is-open' : 'st-sec'}>
      <div className="st-sechead">
        <h2>
          <button type="button" aria-expanded={open} aria-disabled={open} onClick={() => !open && onOpen()}>
            <span className="st-chev">
              <Icon name="next" />
            </span>
            <span className="st-secname">{name}</span>
            <span className="st-seccount">{count}</span>
          </button>
        </h2>
        {open ? action : folded}
      </div>
      {open && <div className="st-secbody">{children}</div>}
    </section>
  );
}

export function RailSections(props: { sections: RailSection[]; open: string; onOpen: (id: string) => void }) {
  return (
    <div className="st-sections">
      {props.sections.map((s) => (
        <Section key={s.id} section={s} open={s.id === props.open} onOpen={() => props.onOpen(s.id)} />
      ))}
    </div>
  );
}
