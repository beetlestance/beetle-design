/** The screen and list row as they were when this comment was made, behind "As it was". */
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DesignComment } from '@beetle-design/contracts';
import { AsItWas } from '../../components/AsItWas.js';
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

export function ThenPicture(props: Props) {
  return (
    <AsItWas id={props.comment.id}>
      <Picture {...props} />
    </AsItWas>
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
  // Made where there was no screen: there is no picture of one to show.
  if (screen === undefined || state === undefined) return null;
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
