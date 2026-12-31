/* Swipe and Difference for a single component: the variant in focus over today's design, in one
   page area. */
import type { ReactNode } from 'react';
import type { People } from '../../app/people.js';
import { Message } from '../../components/Message.js';
import type { Staged } from '../design/componentBoard.js';
import { LiveOverlay, type OverlayProps, type OverlaySide } from '../design/LiveOverlay.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import type { ReviewView } from '../design/useReviewView.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Direction } from './data.js';
import type { VariantPart } from './parts.js';
import { useStaged } from './PartStage.js';
import { useVariant } from './useVariant.js';

interface Props {
  workspace: ReadyWorkspace;
  way: OverlayProps['way'];
  direction: Direction;
  part: VariantPart;
  look: ReviewView['look'];
  people: People | undefined;
  zoom: BoardZoom;
}

function Said({ children }: { children: ReactNode }) {
  return (
    <div className="stage-note">
      <Message small role="status">
        <p>{children}</p>
      </Message>
    </div>
  );
}

const sideOf = (name: string, staged: Staged, { look }: Props): OverlaySide => ({
  name,
  design: staged.design,
  look: {
    screen: staged.screen,
    state: staged.state,
    profile: look.profile.id,
    skin: look.skin.id,
    fixture: staged.fixture,
  },
});

export function PartOverlay(props: Props) {
  const { workspace, way, direction, part, look, people, zoom } = props;
  const variant = useVariant(workspace, direction, people);
  const before = useStaged(workspace.design, workspace.design, part, look.profile.id).staged;
  const after = useStaged(variant.workspace?.design, workspace.design, part, look.profile.id).staged;
  if (before === 'absent') return <Said>Today’s design does not have this component.</Said>;
  if (after === 'absent') return <Said>{direction.name} does not have this component.</Said>;
  if (!before || !after) return <Said>{variant.failed ? `${direction.name} could not be opened.` : 'Opening…'}</Said>;
  return (
    <LiveOverlay
      key={`${direction.id} ${way} ${part.key}`}
      {...{ way, zoom }}
      before={sideOf('Today’s design', before, props)}
      after={sideOf(direction.name, after, props)}
      viewport={look.viewport}
      what={part.title}
    />
  );
}
