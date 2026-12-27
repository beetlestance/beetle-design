/** The screen and list row as they were when this comment was made: folded until asked for, and only
    then read. */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DesignComment } from '@beetle-design/contracts';
import { Icon } from '../../components/Icon.js';
import { titleOf } from './model.js';
import { useOnScreen } from './onScreen.js';
import { previewPath } from './preview.js';
import { MarkedPreview } from './MarkedPreview.js';
import { carried, screenPath } from './view.js';

interface Props {
  project: string;
  comment: DesignComment;
  /** What the version it was made on is called. */
  version: string;
}

const Opened = createContext<{ ids: ReadonlySet<string>; toggle: (id: string) => void }>({
  ids: new Set(),
  toggle: () => undefined,
});

/** Keeps which cards of a panel show their picture, also while a card is folded away with its group. */
export function KeepPictures({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setIds((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return <Opened.Provider value={{ ids, toggle }}>{children}</Opened.Provider>;
}

export function ThenPicture(props: Props) {
  const { ids, toggle } = useContext(Opened);
  const { id } = props.comment;
  const open = ids.has(id);
  return (
    <>
      <button type="button" className="cm-fold" aria-expanded={open} onClick={() => toggle(id)}>
        <Icon name={open ? 'down' : 'next'} />
        As it was
      </button>
      {open && <Picture {...props} />}
    </>
  );
}

function Picture({ project, comment, version: called }: Props) {
  const [search] = useSearchParams();
  const { ref, seen } = useOnScreen(document, false, 'visible');
  const [width, setWidth] = useState(0);
  const measure = useCallback(
    (el: HTMLDivElement | null) => {
      ref(el);
      if (!el) return;
      const observer = new ResizeObserver(() => setWidth(el.clientWidth));
      observer.observe(el);
      return () => {
        observer.disconnect();
        ref(null);
      };
    },
    [ref],
  );
  const { version, state, screen, look, element } = comment;
  const to = { version, state, comment: comment.id, panel: 'comments' };
  const title = `${titleOf(screen)} as it was in ${called}`;
  const path =
    previewPath(project, version, look.skin) +
    '&' +
    new URLSearchParams({ screen, state, profile: look.profile, viewport: look.viewport });
  return (
    <div ref={measure} className="dz-then">
      {seen && width > 0 && (
        <MarkedPreview
          path={path}
          anchor={element}
          row={element.row && element.row.number - 1}
          width={width}
          title={title}
          mark="dz-box"
        />
      )}
      <Link className="dz-open" to={screenPath(project, screen) + carried(search, to)} aria-label={`See ${title}`} />
    </div>
  );
}
