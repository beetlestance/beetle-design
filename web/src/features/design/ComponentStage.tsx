/* The component on the stage: its kinds, live, each with its label and uses, and the pins of its
   comments. */
import { useEffect, useState } from 'react';
import { PageCaption, sizeSaid } from '../../components/PageCaption.js';
import { anchorKey, type Anchor, type Condition, type Hit, type Rect } from '../../../frame/protocol.js';
import { useSides } from '../sides/context.js';
import { cellOf, LABEL_ROOM, type Staged } from './componentBoard.js';
import { variantSaid } from './componentUses.js';
import { anchorsOf, FrameMarks, type Marks } from './FrameMarks.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { drawingOf, titleOf, type Design } from './model.js';
import { liveWords, NotLoading } from './ReviewStage.js';
import type { BoardZoom } from './useBoardZoom.js';
import { useFit } from './useFit.js';
import type { ReadyWorkspace } from './workspace.js';

type Viewport = Design['file']['viewports'][number];

export interface ComponentStageProps {
  workspace: ReadyWorkspace;
  staged: Staged;
  name: string;
  look: { skin: { id: string; label: string }; profile: { id: string } };
  viewport: Viewport;
  conditions: Condition[] | undefined;
  zoom: BoardZoom;
  onScale: (percent: number) => void;
  marks: Marks;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  onElements: ((anchors: Anchor[]) => void) | undefined;
}

const usesSaid = (uses: number) => (uses === 1 ? '1 use' : `${uses} uses`);

/** "Primary · 5 uses" under each kind. */
function Labels({ staged, rects, scale }: { staged: Staged; rects: Record<string, Rect[]>; scale: number }) {
  const several = staged.kinds.length > 1;
  return (
    <ul className="cp-labels" aria-label="Kinds">
      {staged.kinds.map(({ variant, uses }, k) => {
        const at = rects[anchorKey(cellOf(k))]?.[0];
        if (!at) return null;
        const kind = variantSaid(variant) || (several ? 'Plain' : '');
        return (
          <li key={variant} style={{ left: (at.x + at.w / 2) * scale, top: (at.y + at.h - LABEL_ROOM + 12) * scale }}>
            {[kind, uses === 0 ? 'unused' : usesSaid(uses)].filter(Boolean).join(' · ')}
          </li>
        );
      })}
    </ul>
  );
}

function captionOf({ name, look, viewport, staged }: ComponentStageProps): string {
  const more = staged.more > 0 ? [`${staged.more} more ${staged.more === 1 ? 'kind' : 'kinds'} not shown`] : [];
  return [titleOf(name), look.skin.label, sizeSaid(viewport.label, viewport.width), ...more].join(' · ');
}

export function ComponentStage(props: ComponentStageProps) {
  const { workspace, staged, look, viewport, zoom, marks, onPick, onSelect, onElements } = props;
  const { ref, ...fit } = useFit(viewport.width, viewport.height);
  const scale = zoom.scaleOf(fit);
  const percent = Math.round(scale * 100);
  const { onScale } = props;
  useEffect(() => onScale(percent), [percent, onScale]);
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const { both } = useSides();
  const drawing = drawingOf(staged.design, {
    screen: staged.screen,
    state: staged.state,
    profile: look.profile.id,
    skin: look.skin.id,
    pin: true,
    fixture: staged.fixture,
    conditions: props.conditions,
  });
  const failed = !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: viewport.width * scale }}>
        <PageCaption what={captionOf(props)} from={liveWords(workspace, both)} />
        <div
          className={failed === undefined ? 'dz-fw' : 'dz-fw is-failed'}
          style={{ width: viewport.width * scale, height: viewport.height * scale }}
        >
          {drawing.ok && (
            <LiveFrame
              payload={drawing.payload}
              width={viewport.width}
              height={viewport.height}
              scale={scale}
              title={`${titleOf(props.name)} component, live`}
              onResult={setResult}
              anchors={[...(anchorsOf(marks) ?? []), ...staged.kinds.map((_, k) => cellOf(k))]}
              onRects={setRects}
              onPick={onPick}
              onElements={onElements}
            />
          )}
          {drawing.ok && <Labels staged={staged} rects={rects} scale={scale} />}
          {drawing.ok && (
            <FrameMarks {...{ marks, rects, scale, onSelect }} width={viewport.width} height={viewport.height} />
          )}
          {failed !== undefined && <NotLoading reason={failed} onRetry={undefined} />}
        </div>
      </figure>
    </div>
  );
}
