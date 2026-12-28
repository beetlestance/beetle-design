/* The comments on screens the version on view no longer has: answered here, without opening an old
   version. */
import { onAScreen } from '@beetle-design/contracts';
import { SidePanel } from '../../components/SidePanel.js';
import { shift } from '../../components/motion.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { KeepPictures } from '../../components/AsItWas.js';
import { ResolvedFold } from '../../components/Fold.js';
import { tip } from '../../components/HoverLabel.js';
import { DesignCommentItem } from './DesignCommentItem.js';
import type { Placed } from './places.js';
import type { Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';
import { Message } from '../../components/Message.js';

const NONE = 'Nothing is waiting on anything that is gone.';

function List({ workspace, reviewing, list }: { workspace: ReadyWorkspace; reviewing: Reviewing; list: Placed[] }) {
  return (
    <ul className="cm-list">
      {list.map((placed) => (
        <DesignCommentItem key={placed.comment.id} {...{ workspace, placed, reviewing }} />
      ))}
    </ul>
  );
}

export function GoneComments({ workspace, reviewing }: { workspace: ReadyWorkspace; reviewing: Reviewing }) {
  const { gone, goneResolved, writes, selected } = reviewing;
  const parts = gone.some((p) => !onAScreen(p.comment));
  return (
    <SidePanel
      className="rv-comments dz-comments"
      aria-label={`Comments on ${parts ? 'what' : 'screens that'} ${parts ? 'is' : 'are'} gone`}
    >
      <div className="thread-head">
        <h2>{parts ? 'Gone' : gone.length === 1 ? 'On a screen that is gone' : 'On screens that are gone'}</h2>
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={() => shift(() => reviewing.setPanel('none'))}
          {...tip('Close the panel (t)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {writes.error && (
        <p className="cm-check" role="alert">
          {writes.error.message}
        </p>
      )}
      {gone.length === 0 && (
        <Message small>
          <p>{goneResolved.length ? 'No open comments.' : NONE}</p>
        </Message>
      )}
      <KeepPictures>
        {gone.length > 0 && <List {...{ workspace, reviewing }} list={gone} />}
        <ResolvedFold ids={goneResolved.map((p) => p.comment.id)} selected={selected}>
          <List {...{ workspace, reviewing }} list={goneResolved} />
        </ResolvedFold>
      </KeepPictures>
      <ApproveFoot />
    </SidePanel>
  );
}
