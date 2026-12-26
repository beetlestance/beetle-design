/* A small still picture of how a comment's screen was, for one made on another version or whose part
   is gone: that version's page, drawn live but still, with the element outlined. It opens that
   version. */
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DesignComment } from '@beetle-design/contracts';
import { anchorKey, type Rect } from '../../../frame/protocol.js';
import { useDesignFiles } from './data.js';
import { LiveFrame } from './LiveFrame.js';
import { drawingOf, titleOf, type Design } from './model.js';
import { useOnScreen } from './onScreen.js';
import { carried, screenPath } from './view.js';

/** What the comment was made on, as that version draws it. */
function thenOf(design: Design, comment: DesignComment) {
  const screen = design.screens.find((s) => s.id === comment.screen);
  const state = screen?.states.find((s) => s.id === comment.state) ?? screen?.states[0];
  const viewport = design.file.viewports.find((v) => v.id === comment.look.viewport) ?? design.file.viewports[0];
  if (!screen || !state || !viewport) return undefined;
  const { skin, profile } = comment.look;
  const drawing = drawingOf(design, { screen, state, skin, profile });
  return drawing.ok ? { screen, viewport, payload: drawing.payload } : undefined;
}

function Page({ then, comment, width }: { then: ReturnType<typeof thenOf>; comment: DesignComment; width: number }) {
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  if (!then || width === 0) return null;
  const { viewport, payload, screen } = then;
  const scale = width / viewport.width;
  const { file, id, row } = comment.element;
  // Drawn with the content it was made on, so a list's row is at its number.
  const copy = row && row.number - 1;
  return (
    <>
      <LiveFrame
        payload={payload}
        width={viewport.width}
        height={viewport.height}
        scale={scale}
        title={`${screen.title} as it was`}
        inert
        still
        anchors={[{ file, id }]}
        reveal={{ file, id, row: copy }}
        onRects={setRects}
      />
      {rects[anchorKey({ file, id })]
        ?.filter((_, i) => copy === undefined || i === copy)
        .map((r, i) => (
          <span
            key={i}
            className="dz-box"
            aria-hidden="true"
            style={{ left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale }}
          />
        ))}
    </>
  );
}

export function ThenPicture({ project, comment }: { project: string; comment: DesignComment }) {
  const [search] = useSearchParams();
  const { ref, seen } = useOnScreen(document);
  const files = useDesignFiles(project, seen ? comment.version : undefined, true);
  const parsed = files.data?.version.id === comment.version ? files.data.parsed : undefined;
  const then = parsed?.ok ? thenOf(parsed.design, comment) : undefined;
  const [width, setWidth] = useState(0);
  const measure = useCallback(
    (element: HTMLDivElement | null) => {
      ref(element);
      if (element && element.clientWidth !== width) setWidth(element.clientWidth);
    },
    [ref, width],
  );
  const to = { version: comment.version, state: comment.state, comment: comment.id, panel: 'comments' };
  const ratio = then ? then.viewport.width / then.viewport.height : 1.6;
  return (
    <div ref={measure} className="dz-then" style={{ aspectRatio: Math.max(ratio, 1.6) }}>
      {seen && <Page then={then} comment={comment} width={width} />}
      <Link
        className="dz-open"
        to={screenPath(project, comment.screen) + carried(search, to)}
        aria-label={`See ${titleOf(comment.screen)} as it was`}
      />
    </div>
  );
}
