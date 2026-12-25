/* The live page under review with its caption: what is shown, and whether it is live, just updated
   or an older version. A state that does not load says why. */
import { useEffect, useState } from 'react';
import type { Anchor, Hit, Rect } from '../../../frame/protocol.js';
import { anchorsOf, FrameMarks, revealOf, type Marks } from './FrameMarks.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { drawingOf, stateName, type Design, type Look } from './model.js';
import { useFit } from './useFit.js';
import type { BoardZoom } from './useBoardZoom.js';
import type { Tried } from './trying/link.js';
import { statusLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

type Viewport = Design['file']['viewports'][number];

function captionOf(design: Design, look: Look, viewport: Viewport, tried: Tried | undefined): string {
  if (tried) return `${look.screen.title} · ${stateName(look.state.id)} · ${tried.field.name} · ${tried.label}`;
  const skin = design.file.skins.find((s) => s.id === look.skin)?.label ?? look.skin;
  const running = look.run ? ' · Running' : '';
  return `${look.screen.title} · ${stateName(look.state.id)} · ${skin} · ${viewport.label} ${viewport.width}${running}`;
}

function Status({ workspace }: { workspace: ReadyWorkspace }) {
  const { answer, version, older, updated, direction } = workspace;
  const label = statusLabel(answer.versions, version);
  const closed = direction && direction.state !== 'open';
  const named = older ? `${label} · read only` : updated ? `Updated just now · ${label}` : `Live · ${label}`;
  const ofDirection = closed
    ? `${direction.state === 'used' ? 'Used' : 'Closed'} · read only`
    : updated
      ? 'Updated just now'
      : 'Live';
  const text = direction ? ofDirection : named;
  return (
    <span className={updated ? 'dz-live is-new' : 'dz-live'} role="status">
      {!older && <span className="dz-dot" aria-hidden="true" />}
      {text}
    </span>
  );
}

export function ReviewStage(props: {
  workspace: ReadyWorkspace;
  look: Look;
  viewport: Viewport;
  /** The content value on the page instead of the profile's. */
  tried: Tried | undefined;
  zoom: BoardZoom;
  onScale: (scale: number) => void;
  onOpened: (id: string | null) => void;
  /** Pins and outlines over the page; undefined while it runs. */
  marks: Marks | undefined;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  /** Asks for the elements a comment can name, while one is being written. */
  onElements: ((anchors: Anchor[]) => void) | undefined;
}) {
  const { workspace, look, viewport, tried, zoom, onScale, onOpened, marks, onPick, onSelect, onElements } = props;
  const { ref, ...fit } = useFit(viewport.width, viewport.height);
  const scale = zoom.scaleOf(fit);
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const drawing = drawingOf(workspace.design, look);
  const failed = !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: viewport.width * scale }}>
        <figcaption>
          <span className="dz-cap">{captionOf(workspace.design, look, viewport, tried)}</span>
          {failed !== undefined && <span className="dz-badge is-fail">This state does not load</span>}
          <Status workspace={workspace} />
        </figcaption>
        <div
          className="dz-fw"
          data-w={viewport.width}
          style={{ width: viewport.width * scale, height: viewport.height * scale }}
        >
          {drawing.ok && (
            <LiveFrame
              payload={drawing.payload}
              width={viewport.width}
              height={viewport.height}
              scale={scale}
              title={`${look.screen.title}, ${stateName(look.state.id)}, live design`}
              onResult={setResult}
              onOpened={onOpened}
              anchors={anchorsOf(marks)}
              reveal={revealOf(marks)}
              onRects={setRects}
              onPick={onPick}
              onElements={onElements}
            />
          )}
          {drawing.ok && marks && (
            <FrameMarks
              marks={marks}
              rects={rects}
              scale={scale}
              width={viewport.width}
              height={viewport.height}
              onSelect={onSelect}
            />
          )}
          {failed !== undefined && (
            <p className="dz-failnote" role="alert">
              {failed}
            </p>
          )}
        </div>
      </figure>
    </div>
  );
}
