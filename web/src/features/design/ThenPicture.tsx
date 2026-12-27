/** The screen and list row as they were when this comment was made. */
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DesignComment } from '@beetle-design/contracts';
import { titleOf } from './model.js';
import { useOnScreen } from './onScreen.js';
import { previewPath } from './preview.js';
import { MarkedPreview } from './MarkedPreview.js';
import { carried, screenPath } from './view.js';

export function ThenPicture({ project, comment }: { project: string; comment: DesignComment }) {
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
  const title = titleOf(screen) + ' as it was';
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
