/* Swipe and Difference in Compare on variants: the variant in focus over today's design, at the
   screen and state on view, in one page area. */
import type { People } from '../../app/people.js';
import { LiveOverlay, type OverlayProps } from '../design/LiveOverlay.js';
import { stateName, type Design } from '../design/model.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Direction } from './data.js';
import { useVariant } from './useVariant.js';
import { placeIn, Same, type ColumnProps, type Shown } from './VariantColumn.js';

interface Props {
  workspace: ReadyWorkspace;
  way: OverlayProps['way'];
  direction: Direction;
  at: Shown;
  people: People | undefined;
  zoom: BoardZoom;
  same: ColumnProps['same'];
}

const TODAY_NAME = 'Today’s design';

function sideOf(design: Design, name: string, at: Shown) {
  const place = placeIn(design, at);
  return place && { name, design, look: { ...place, profile: at.profile, skin: at.skin } };
}

/** In the page area's place: the variant is on its way, or one of the two lacks the state. */
function Said({ children }: { children: React.ReactNode }) {
  return (
    <p className="vr-none" role="status">
      {children}
    </p>
  );
}

export function VariantsOverlay({ workspace, way, direction, at, people, zoom, same }: Props) {
  const variant = useVariant(workspace, direction, people);
  if (!variant.workspace) {
    if (!variant.failed) return <Said>Opening…</Said>;
    return (
      <Said>
        {direction.name} could not be opened.{' '}
        <button type="button" className="btn ghost" onClick={variant.retry}>
          Retry
        </button>
      </Said>
    );
  }
  const before = sideOf(workspace.design, TODAY_NAME, at);
  const after = sideOf(variant.workspace.design, direction.name, at);
  if (!before || !after) return <Said>{before ? direction.name : TODAY_NAME} does not have this state.</Said>;
  const { screen, state } = after.look;
  return (
    <LiveOverlay
      key={`${direction.id} ${way} ${screen.id}`}
      {...{ way, before, after, zoom }}
      viewport={at.viewport}
      what={`${screen.title} · ${stateName(state.id)}`}
      note={same && <Same {...same} />}
    />
  );
}
