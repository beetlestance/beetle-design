/* What Review's right panel is about: the state on view, or its whole screen. The tab is in the link
   (`scope=screen`); comments, findings and Approve follow it. */
import { standingSaid } from '../../components/words.js';
import type { Status } from '../review/reviewState.js';
import { numbered } from './commentsHere.js';
import type { ScreenDef } from './model.js';
import { isResolved, isUnfixed } from './places.js';
import { statesOf } from './places-named.js';
import { useDesignReview } from './reviewData.js';
import { useScreenApproval } from './useScreenApproval.js';
import { useScreenFindings } from './useScreenFindings.js';
import type { CheckJob } from './checkStore.js';
import type { Reviewing } from './useReviewing.js';
import { useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** The whole screen's comments, and where it stands. */
export interface Whole {
  items: ReturnType<typeof numbered>;
  status: Status;
  said: string;
}

/** An open finding of Break UI is of the whole screen, whichever tab the link names. */
export function useScope() {
  const [params, change] = useQueryChange();
  const screen = params.get('scope') === 'screen' || params.has('break');
  return {
    onScreen: screen,
    // Leaving the screen's tab leaves Break UI's finding too.
    pick: (whole: boolean) => change({ scope: whole ? 'screen' : undefined, break: undefined, finding: undefined }),
  };
}

function wholeOf(screen: ScreenDef, own: Reviewing['own'], status: Status): Whole {
  const items = numbered(own, screen.id, statesOf(screen));
  const waits = items.filter(({ placed: { comment } }) =>
    status === 'fixed' ? comment.status === 'fixed' : isUnfixed(comment),
  );
  return { items, status, said: status === 'approved' ? '' : standingSaid(status, waits.length) };
}

interface At {
  screen: ScreenDef;
  look: Pick<CheckJob, 'viewport'> & { skin: { id: string }; profile: { id: string } };
}

/** The screen's side of the panel, and which side is on view. A variant has its states alone. */
export function useScoped(workspace: ReadyWorkspace, { screen, look }: At, reviewing: Reviewing) {
  const { onScreen, pick } = useScope();
  const on = onScreen && !workspace.direction;
  const review = useDesignReview(workspace.project, workspace.direction?.id).data;
  const approval = useScreenApproval(workspace, screen, look.profile.id, review);
  const findings = useScreenFindings(workspace.design, on ? screen : undefined, look);
  const whole = on ? wholeOf(screen, reviewing.own, review?.statuses[screen.id] ?? 'undecided') : undefined;
  return {
    /** Set while the panel is about the screen. */
    whole,
    approval,
    findings,
    approve: on ? approval.approve : reviewing.approve,
    tabs: workspace.direction ? null : <ScopeTabs onScreen={on} onPick={pick} />,
  };
}

export type Scoped = ReturnType<typeof useScoped>;

/** What the tabs and the buttons on top count, on the side on view. */
export function countsOf({ whole, findings }: Scoped, reviewing: Reviewing, state: number | undefined, broke: number) {
  const listed = whole ? whole.items.map((i) => i.placed) : [...reviewing.mine, ...reviewing.earlier];
  return {
    comments: listed.filter((p) => !isResolved(p)).length,
    open: listed.filter((p) => isUnfixed(p.comment)).length,
    findings: whole ? findings.count + broke : state,
  };
}

function ScopeTabs({ onScreen, onPick }: { onScreen: boolean; onPick: (whole: boolean) => void }) {
  return (
    <div className="seg tray pt-scope" role="group" aria-label="What the panel is about">
      <button type="button" aria-pressed={onScreen} onClick={() => !onScreen && onPick(true)}>
        Screen
      </button>
      <button type="button" aria-pressed={!onScreen} onClick={() => onScreen && onPick(false)}>
        State
      </button>
    </div>
  );
}
