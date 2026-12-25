/* The Directions screen's dock: the state, skin and size every design is drawn in, and the closed
   ones. */
import { useEffect, useState } from 'react';
import { Segment } from '../../components/Segment.js';
import { bySize } from '../../components/ViewDock.js';
import { viewportIcon } from '../../components/Icon.js';
import { DesignDock } from '../design/DesignDock.js';
import { stateName, type Design, type StateDef } from '../design/model.js';
import { SizeGroup } from '../design/SizeGroup.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { DirectionsView } from './useDirectionsView.js';

interface Props {
  view: DirectionsView;
  design: Design;
  states: StateDef[];
  closed: number;
  onClosed: () => void;
  admin: boolean;
  zoom: BoardZoom;
}

/** The share of its page's width a column is drawn at, followed as the columns change. */
function useColumnScale(width: number) {
  const [scale, setScale] = useState<number>();
  useEffect(() => {
    const board = document.querySelector('.dr-page');
    if (!board) return undefined;
    const watch = new ResizeObserver(() => setScale(board.clientWidth / width));
    watch.observe(board);
    return () => watch.disconnect();
  });
  return scale;
}

const after = (list: readonly { id: string }[], current: string) =>
  list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;

function StateChoice({ view, states }: { view: DirectionsView; states: StateDef[] }) {
  const current = states.find((s) => s.id === view.state) ?? states[0];
  if (!current) return null;
  return (
    <>
      {states.length === 1 ? (
        <span className="dr-state">
          State: <b>{stateName(current.id)}</b>
        </span>
      ) : (
        <label className="dr-state">
          {view.size === 'phone' ? <span className="sr-only">State</span> : <span>State:</span>}
          <select value={current.id} onChange={(e) => view.change({ state: e.target.value, comment: undefined })}>
            {states.map((s) => (
              <option key={s.id} value={s.id}>
                {stateName(s.id)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

export function DirectionsDock({ view, design, states, closed, onClosed, admin, zoom }: Props) {
  const { skin, viewport } = view.look;
  const { skins, viewports } = design.file;
  const scale = useColumnScale(viewport.width);
  useReviewKeys({
    ...zoom.keys,
    j: () => view.step(1),
    k: () => view.step(-1),
    s: () => view.change({ skin: after(skins, skin.id) }),
    v: () => view.change({ vp: after(viewports, viewport.id) }),
  });
  const more = view.size !== 'phone';
  const chosen = more && closed > 0;
  const note = more && !admin;
  return (
    <DesignDock
      groups={{
        look: (
          <>
            <StateChoice view={view} states={states} />
            <Segment
              label="Skin (s)"
              tray
              choices={skins.map((s) => ({
                key: s.id,
                label: s.label,
                title: `${s.label} skin (s)`,
                pressed: s.id === skin.id,
                onPick: () => view.change({ skin: s.id }),
              }))}
            />
          </>
        ),
        size: (
          <Segment
            label="Size (v)"
            tray
            choices={bySize(viewports).map((v) => ({
              key: v.id,
              label: v.label,
              icon: viewportIcon(v.width),
              title: `${v.label} (v): ${v.width} px`,
              pressed: v.id === viewport.id,
              onPick: () => view.change({ vp: v.id }),
            }))}
          />
        ),
        zoom: <SizeGroup zoom={zoom} scale={scale} />,
        note: (chosen || note) && (
          <>
            {chosen && (
              <button type="button" className="dock-btn" aria-label={`Closed directions, ${closed}`} onClick={onClosed}>
                Closed {closed}
              </button>
            )}
            {note && <span className="dr-admins">Admins choose</span>}
          </>
        ),
      }}
    />
  );
}
