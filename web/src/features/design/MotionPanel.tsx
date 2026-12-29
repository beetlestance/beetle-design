/* The right panel's Motion tab in Play: what moved in the last move, and the tools that play it. */
import type { ReactNode } from 'react';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { tip } from '../../components/HoverLabel.js';
import { Message } from '../../components/Message.js';
import { shift } from '../../components/motion.js';
import { SidePanel } from '../../components/SidePanel.js';
import type { AheadSaid } from './moveAhead.js';
import { MotionList, MoveCard } from './MotionList.js';
import { playRows, type Named } from './motionRows.js';
import type { Motion } from './useMotion.js';

/** What the list says while nothing has moved: the picked interaction's move, if one is picked. */
function Still({ ahead }: { ahead: AheadSaid | undefined }) {
  if (!ahead)
    return (
      <Message small>
        <p className="ins-lead">Nothing has moved yet.</p>
        <p>Use the page. What moves is listed here, with its values.</p>
      </Message>
    );
  return (
    <>
      {ahead.row && <MoveCard row={ahead.row} />}
      {ahead.note && (
        <Message small>
          <p>{ahead.note}</p>
        </Message>
      )}
    </>
  );
}

export function MotionPanel(props: {
  motion: Motion;
  named: Named;
  ahead: AheadSaid | undefined;
  tabs: ReactNode;
  onHide: () => void;
}) {
  const { motion, named, ahead, tabs, onHide } = props;
  const rows = playRows(motion, named);
  return (
    <SidePanel className="rv-comments dz-comments" aria-label="Motion">
      <div className="thread-head">
        {tabs}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={() => shift(onHide)}
          {...tip('Close the panel (t)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {rows.length > 0 ? <MotionList motion={motion} rows={rows} /> : <Still ahead={ahead} />}
      <ApproveFoot />
    </SidePanel>
  );
}
