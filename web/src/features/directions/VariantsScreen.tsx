/* Compare on variants: what it says while there is nothing to draw, else the variants. */
import { useState, type ReactNode } from 'react';
import { useProjectRole } from '../../app/account.js';
import type { Mode, Off } from '../../components/Modes.js';
import { useTheme } from '../../components/Theme.js';
import { Message, type MessageProps } from '../../components/Message.js';
import { CompareButton } from '../design/CompareButton.js';
import { DesignRail } from '../design/DesignRail.js';
import { DesignTop } from '../design/DesignTop.js';
import { NoScreen } from '../design/NoScreen.js';
import { StageBar } from '../design/StageBar.js';
import { useBoardZoom } from '../design/useBoardZoom.js';
import { useStageChrome } from '../design/useStageChrome.js';
import { lookOf, useQueryChange } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { ClosedDialog } from './ClosedDialog.js';
import { CopyLine } from './CopyLine.js';
import { useDirections, type Direction } from './data.js';
import { defaultStateOf } from './model.js';
import { useVariantsChanged } from './useVariantsChanged.js';
import { useVariantsView, type VariantsView } from './useVariantsView.js';
import { useTray } from './VariantsBar.js';
import { VariantsReview } from './VariantsReview.js';

const NOTHING_TO_PRESS = 'there is no variant on view';
const PRESS_OFF: Partial<Record<Mode, Off>> = {
  comment: { name: `Comment: ${NOTHING_TO_PRESS}`, why: NOTHING_TO_PRESS },
  inspect: { name: `Inspect: ${NOTHING_TO_PRESS}`, why: NOTHING_TO_PRESS },
  play: { name: `Play: ${NOTHING_TO_PRESS}`, why: NOTHING_TO_PRESS },
};

/** A message on the stage, with the screens beside it and the bar Compare has, which has the way
    out. */
function Nothing(
  props: { workspace: ReadyWorkspace; screen: string; view: VariantsView; children?: ReactNode } & MessageProps,
) {
  const { workspace, screen, view, children, ...message } = props;
  useReviewKeys({ Escape: view.stop });
  const [params] = useQueryChange();
  const chrome = useStageChrome();
  const { viewport } = lookOf(workspace.design, params, useTheme());
  const zoom = useBoardZoom('variants');
  const ways = useTray(view);
  return (
    <>
      <DesignTop workspace={workspace} view="review" screen={screen} />
      <main id="design-main" className={`rv-main dz-stage ${chrome.classOf(false, false)}`}>
        <div className="stage-note">
          <Message {...message}>{children}</Message>
        </div>
      </main>
      {chrome.shown && <DesignRail workspace={workspace} screen={screen} current="" />}
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: viewport.id }}
        zoom={{ zoom, scale: undefined }}
        compare={<CompareButton workspace={workspace} on onStop={view.stop} ways={ways} />}
        play={{ mode: 'comment', onMode: () => undefined, off: PRESS_OFF }}
        playing={undefined}
      />
    </>
  );
}

/** Every variant is used or closed. */
function AllClosed(props: Parameters<typeof VariantsReview>[0] & { screen: string }) {
  const { workspace, view, directions, people, screen } = props;
  const admin = useProjectRole() === 'admin';
  const [listed, setListed] = useState(false);
  return (
    <>
      <Nothing
        {...{ workspace, screen, view }}
        art="empty"
        title="No open variants"
        actions={
          <button type="button" className="btn vr-closedbtn" onClick={() => setListed(true)}>
            Closed {directions.length}
          </button>
        }
      />
      {listed && (
        <ClosedDialog
          project={workspace.project}
          closed={directions}
          people={people}
          admin={admin}
          onShow={(direction) => view.show(direction.id)}
          onClose={() => setListed(false)}
        />
      )}
    </>
  );
}

type Shell = Parameters<typeof Nothing>[0];

/** The link names a variant there is not. */
function Gone(shell: Pick<Shell, 'workspace' | 'screen' | 'view'>) {
  const { view } = shell;
  return (
    <Nothing
      {...shell}
      art="notfound"
      title="No such variant"
      actions={
        <button type="button" className="btn" onClick={() => view.change({ direction: undefined, one: undefined })}>
          Back to the variants
        </button>
      }
    >
      <p>It may have been removed.</p>
    </Nothing>
  );
}

function NoneYet(shell: Pick<Shell, 'workspace' | 'screen' | 'view'>) {
  return (
    <Nothing {...shell} art="empty" title="No variants yet">
      <p>Ask your agent:</p>
      <CopyLine words={`Show me three variants of ${shell.view.screen?.title ?? shell.screen}.`} />
    </Nothing>
  );
}

/** How every open variant, and a closed one the link names, looks against today's design; the one in
    focus is drawn first. */
function useCompared(workspace: ReadyWorkspace, screen: string, directions: readonly Direction[]) {
  const [params] = useQueryChange();
  const asked = params.get('direction');
  const own = workspace.design.screens.find((s) => s.id === screen);
  return useVariantsChanged(
    workspace,
    directions
      .filter((d) => d.state === 'open' || d.id === asked)
      .sort((a, b) => Number(b.id === asked) - Number(a.id === asked)),
    params.get('state') ?? (own && defaultStateOf(own)?.id),
  );
}

export function VariantsScreen({ workspace, screen }: { workspace: ReadyWorkspace; screen: string }) {
  const { data } = useDirections(workspace.project);
  const directions = data?.directions ?? [];
  const compared = useCompared(workspace, screen, directions);
  const view = useVariantsView(workspace, directions, screen, compared);
  const shell = { workspace, screen, view };
  if (!data) return <Nothing {...shell} role="status" title="Opening the variants" />;
  if (view.gone) return <Gone {...shell} />;
  if (directions.length === 0) return <NoneYet {...shell} />;
  const props = { workspace, view, directions, people: data.people };
  if (view.open.length === 0 && !view.closed) return <AllClosed {...props} screen={screen} />;
  if (!view.screen) return <NoScreen workspace={workspace} id={screen} />;
  return <VariantsReview {...props} />;
}
