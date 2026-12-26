/* Commenting on the screen under review, and approving its state on view: the panel, the selected comment (in the
   link), the comment being written, and the state's status. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import type { Anchor, Hit } from '../../../frame/protocol.js';
import { useReadOnly } from '../../app/account.js';
import { thisBrowser } from '../../app/browser.js';
import { useResolvedPin } from '../../components/resolved.js';
import { decisionFor } from './decision.js';
import type { Marks } from './FrameMarks.js';
import type { ScreenDef, StateDef } from './model.js';
import type { Move } from './moves.js';
import type { Play } from './usePlay.js';
import { onPart, partName } from './partName.js';
import { isResolved, isUnfixed, placedIn, type Placed } from './places.js';
import { useDesignReview, useReviewWrites } from './reviewData.js';
import { carried, screenPath, useQueryChange, type Change } from './view.js';
import { comboKey } from './useCoverage.js';
import { undecidable, versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

export interface Draft {
  screen: string;
  /** Undefined until a press on the frame or the element list says which. */
  hit: Hit | undefined;
  /** The move it was started after, while playing: it keeps that. */
  move?: Move | undefined;
}

/** The component a press was last on, and, where it shares a sheet, the sheet's components. */
export interface Component {
  name: string;
  variant: string;
  sheet?: { key: string; names: string[] } | undefined;
}

export interface Looked {
  /** The component on the stage: the comments are its own, and `screen` and `state` say where its
      drawing takes its content from. */
  component?: Component | undefined;
  screen: ScreenDef;
  state: StateDef;
  run: boolean;
  inspect?: boolean;
  /** Play, where the view has it: the last move, and showing one again. */
  play?: Play | undefined;
  look: { skin: { id: string }; viewport: { id: string }; profile: { id: string } };
}

/** The side panel, in the link: comments, checks, the comments on gone screens and, while comparing,
    the changes share its place. */
export type Panel = 'uses' | 'comments' | 'checks' | 'gone' | 'changes' | 'none';

/** Where the comments are shown when it is not Review: which panel is open, and how to get to a
    comment of another screen. */
export interface Host {
  panel: Panel;
  setPanel: (next: Panel) => void;
  goTo: (screen: string, change: Change) => void;
}

/** Where the state on view stands: its status, its approval, and whether that did not carry to the
    version on screen. */
const standingAt = (review: DesignReviewResponse | undefined, screen: string, state: string) => ({
  place: `${screen}/${state}`,
  status: review?.stateStatuses[screen]?.[state] ?? 'undecided',
  decision: decisionFor(review?.decisions, screen, state),
  lapsed: review?.lapsedStates[screen]?.includes(state) === true,
});

/** Whether a comment counts on the state: it was made there, or its fix says the answer is there. */
const onState = ({ comment, spot }: Placed, screen: string, state: string) =>
  [comment, spot].some((at) => at.screen === screen && at.state === state);

interface Shown {
  screen: string;
  state: string;
  /** The components on the stage. */
  components: string[] | undefined;
}

/** The component's comments, or else those of screens; and of the components that are gone. */
function commentsFor(all: Placed[], { screen, state, components }: Shown) {
  if (components !== undefined) {
    const own = all.filter((p) => components.includes(p.comment.component ?? ''));
    return { own, here: own, said: [], all: [] };
  }
  const screens = all.filter((p) => p.comment.component === undefined);
  return {
    own: screens,
    here: screens.filter((p) => p.lacks !== 'screen' && p.spot.screen === screen),
    said: screens.filter((p) => onState(p, screen, state)),
    all,
  };
}

/** The comments by where they are in the version on screen: this screen's or component's, numbered
    in the order made; those of it whose element is gone; and those on screens that are gone. `said`
    are those that count on the state on view. */
function useComments(workspace: ReadyWorkspace, at: Shown, enabled: boolean) {
  const { screen, state } = at;
  const review = useDesignReview(workspace.project, workspace.direction?.id, enabled);
  const placed = (review.data?.comments ?? []).map((c) => placedIn(workspace.design, c));
  const { here, said, all } = commentsFor(placed, at);
  return {
    people: review.data?.people,
    you: review.data?.you,
    said,
    mine: here.filter((p) => !p.lacks),
    earlier: here.filter((p) => p.lacks === 'element'),
    gone: all.filter((p) => p.lacks === 'screen' && p.comment.status !== 'resolved'),
    goneResolved: all.filter((p) => p.lacks === 'screen' && p.comment.status === 'resolved'),
    ...standingAt(review.data, screen, state),
    failed: review.isError && !review.data,
    reload: () => void review.refetch(),
  };
}

type Comments = ReturnType<typeof useComments>;

/** What the Comments tab counts: this screen's comments that are not resolved. */
export const unresolvedHere = ({ mine, earlier }: Pick<Comments, 'mine' | 'earlier'>) =>
  [...mine, ...earlier].filter((p) => !isResolved(p)).length;

/** On a sheet, choosing a comment goes to its own component. */
const goingTo = ({ sheet }: Component, { component }: Placed['comment']): Change =>
  sheet && component !== undefined ? { component } : {};

/** The selected comment lives in the link; choosing one shows its state, on its screen. */
function useSelected(project: string, at: Looked, host: Host | undefined) {
  const [params, change] = useQueryChange();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const select = ({ comment, spot, lacks }: Placed, panel: Panel = 'comments', also: Change = {}) => {
    if (at.component) return change({ ...also, comment: comment.id, panel, ...goingTo(at.component, comment) });
    const next: Change = {
      ...also,
      comment: comment.id,
      state: spot.state,
      panel: lacks === 'screen' ? 'gone' : panel,
      // While comparing, a change in the files would keep its own state on view.
      ...(search.has('against') && { sel: 'none' }),
    };
    if (lacks === 'screen' || spot.screen === at.screen.id) return change(lacks ? { ...next, state: undefined } : next);
    if (host) return host.goTo(spot.screen, next);
    void navigate(screenPath(project, spot.screen) + carried(search, next));
  };
  return { selected: params.get('comment') ?? undefined, select };
}

/** A pin for each of this screen's comments, numbered in the order made. A resolved one keeps its
    number and has its pin only while `pinned` says so. */
const marksOf = (
  design: ReadyWorkspace['design'],
  mine: Placed[],
  pinned: (id: string) => boolean,
  selected: string | undefined,
  draft: Draft | undefined,
): Marks => ({
  pins: mine
    .map(({ comment, spot }, i) => ({
      ...spot.element,
      comment: comment.id,
      n: i + 1,
      on: onPart(partName(design, spot.element, comment.look.profile, spot.screen), spot.element.id),
      status: comment.status,
      selected: comment.id === selected,
    }))
    .filter((pin) => pin.status !== 'resolved' || pinned(pin.comment)),
  draft: draft?.hit,
  boxes: [],
});

/** `screen` names what a draft belongs to: a screen's id, or a component's file. */
function useDraft(screen: string, { run, inspect }: Pick<Looked, 'run' | 'inspect'>) {
  const [draft, setDraft] = useState<Draft>();
  // A draft belongs to the screen it was started on; Run and Inspect hide it, but for one that was
  // started in Run, after a move.
  const hidden = inspect === true || (run && draft?.move === undefined);
  const current = draft?.screen === screen && !hidden ? draft : undefined;
  const [missed, setMissed] = useState(false);
  return {
    draft: current,
    missed,
    start: (hit?: Hit, move?: Move) => {
      setMissed(false);
      setDraft({ screen, hit, move });
    },
    close: () => setDraft(undefined),
    pick: (hit: Hit | null) => {
      setMissed(hit === null);
      if (hit) setDraft({ screen, hit, move: draft?.move });
    },
    choose: (anchor: Anchor) => current && setDraft({ ...current, hit: { ...anchor, fx: 0.5, fy: 0.5 } }),
  };
}

const LEFT_PLAY: Change = { run: undefined, back: undefined };

const NOT_LOADING = 'This state does not load, so it cannot be approved.';

/** Why the version on view takes no approval at all: a draft, or an older one. */
function closedTo({ answer, version, older }: ReadyWorkspace): string | undefined {
  const draft = undecidable(answer.versions, version);
  if (draft) return draft;
  return older ? `${versionLabel(answer.versions, version)} is read only.` : undefined;
}

/** Why the state cannot be approved here: the version, or a state that does not load. */
function whyNot(workspace: ReadyWorkspace, at: Looked): string | undefined {
  const closed = closedTo(workspace);
  if (closed) return closed;
  const { coverage } = workspace;
  const drawn = coverage.results.get(comboKey(at.screen.id, at.state.id, at.look.profile.id));
  return drawn?.ok === false ? NOT_LOADING : undefined;
}

/** Approving the state on view at the version on screen: only a named version takes it, and the
    state's open comments are asked about first. */
function useApproval(workspace: ReadyWorkspace, at: Looked, shown: Comments) {
  const { design, project, direction } = workspace;
  const screen = at.screen.id;
  const state = at.state.id;
  const viewer = useReadOnly();
  // A used or closed direction is read, never written.
  const readOnly = viewer || (direction !== undefined && direction.state !== 'open');
  const writes = useReviewWrites(project, direction?.id);
  const why = whyNot(workspace, at);
  const [asking, setAsking] = useState(false);
  const open = shown.said.filter((p) => isUnfixed(p.comment)).length;
  const approved = shown.status === 'approved' && shown.decision?.version === design.versionId;

  const save = () => {
    setAsking(false);
    writes.decide.mutate({ screen, state, request: { decision: 'approved', version: design.versionId, state } });
  };
  /** Withdraws the approval, whichever version it was made at. */
  const undo = () => !readOnly && !writes.saving && writes.decide.mutate({ screen, state, request: null });
  const approve = () => {
    // A direction takes no decision: it is used or it is not.
    if (direction || readOnly || why || writes.saving) return;
    if (approved) return undo();
    if (open > 0) setAsking(true);
    else save();
  };

  const confirm = { open: asking ? open : 0, save, cancel: () => setAsking(false) };
  return {
    readOnly,
    writes,
    why,
    closed: direction ? undefined : closedTo(workspace),
    approved,
    approve,
    undo,
    confirm,
  };
}

/** How the screen on view was drawn, kept with a comment on it. */
const seenAt = ({ look }: Looked) => ({
  skin: look.skin.id,
  viewport: look.viewport.id,
  profile: look.profile.id,
  browser: thisBrowser,
});

/** What a new comment says of the component it is on: the one whose file it is pinned in. */
function onComponentSaid({ component }: Looked, file: string) {
  if (!component) return undefined;
  const name = /^components\/(.+)\.html$/.exec(file)?.[1] ?? component.name;
  const variant = name === component.name ? component.variant : '';
  return { component: name, ...(variant !== '' && { variant }) };
}

/** The new comment as it is sent: where it is pinned, what was on view and the move it is about. */
function requestOf(version: string, at: Looked, { hit, move }: { hit: Hit; move?: Move | undefined }, text: string) {
  return {
    screen: at.screen.id,
    state: at.state.id,
    version,
    ...onComponentSaid(at, hit.file),
    element: { file: hit.file, id: hit.id, fx: hit.fx, fy: hit.fy },
    look: seenAt(at),
    text,
    ...(move && { move }),
  };
}

const ON_SCREEN: readonly Panel[] = ['comments', 'checks', 'gone', 'none'];
const ON_COMPONENT: readonly Panel[] = ['uses', 'comments', 'gone', 'none'];

/** The panel the link names. Else a screen's comments, its changes while it is compared with an
    earlier version, and a component's uses unless the link names one of its comments. */
function panelOf(params: URLSearchParams, component: boolean): Panel {
  const comparing = params.has('against');
  const listed: readonly Panel[] = component ? ON_COMPONENT : comparing ? [...ON_SCREEN, 'changes'] : ON_SCREEN;
  const found = listed.find((p) => p === params.get('panel'));
  if (found) return found;
  if (component && !params.has('comment')) return 'uses';
  return comparing ? 'changes' : 'comments';
}

/** The panel and the finding chosen in it, both in the link. Asking for a panel's list ends
    Inspect, which has the panel while it is on. */
function usePanel(component: boolean) {
  const [params, change] = useQueryChange();
  const panel = panelOf(params, component);
  return {
    panel,
    setPanel: (next: Panel) => change(next === 'none' ? { panel: next } : { panel: next, inspect: undefined }),
    finding: params.get('finding') ?? undefined,
    selectFinding: (finding: string | undefined) => change({ finding, panel: 'checks', break: undefined }),
  };
}

/** The components whose comments are on view, and what a draft belongs to: the page, whichever of a
    sheet's components it is pinned to. */
function stagedFor({ component, screen }: Looked) {
  if (!component) return { components: undefined, drafts: screen.id };
  const { name, sheet } = component;
  return { components: sheet?.names ?? [name], drafts: `components/${sheet?.key ?? name}` };
}

export function useReviewing(workspace: ReadyWorkspace, at: Looked, host?: Host, enabled = true) {
  const { project, design } = workspace;
  const screen = at.screen.id;
  const { components, drafts } = stagedFor(at);
  const comments = useComments(workspace, { screen, state: at.state.id, components }, enabled);
  const pinned = useResolvedPin();
  const { selected, select } = useSelected(project, at, host);
  const writing = useDraft(drafts, at);
  /** A comment being written on a paused move of Play: the page takes it as in Comment. */
  const composing = at.run && writing.draft !== undefined;
  // In Run the page is live, and in Inspect a press is Inspect's: neither shows pins.
  const bare = (at.run && !composing) || at.inspect === true;
  const approval = useApproval(workspace, at, comments);
  const { readOnly, writes } = approval;
  const own = usePanel(at.component !== undefined);
  const shown = host ? { ...own, panel: host.panel, setPanel: host.setPanel } : own;

  const close = () => {
    writing.close();
    writes.reset();
  };

  const [, change] = useQueryChange();
  // From another mode, the comment key goes back to commenting.
  const newComment = () => {
    // In full screen there is no box to write in.
    if (at.play?.full) return;
    const move = at.run ? at.play?.last : undefined;
    if (move && !readOnly) writing.start(undefined, move);
    else if (bare) change({ run: undefined, inspect: undefined });
    else if (!readOnly) writing.start();
  };

  /** Comments on a part Inspect has chosen. */
  const commentOn = (anchor: Anchor) => {
    change({ run: undefined, inspect: undefined, panel: 'comments' });
    writing.start({ file: anchor.file, id: anchor.id, fx: 0.5, fy: 0.5 });
  };

  const toggle = (panel: Panel) => shown.setPanel(!at.inspect && shown.panel === panel ? 'none' : panel);

  const send = async (text: string) => {
    const { hit, move } = writing.draft ?? {};
    if (!hit) return;
    try {
      const comment = await writes.add.mutateAsync(requestOf(design.versionId, at, { hit, move }, text));
      writing.close();
      // Sent from Play, the comment is read in Comment.
      select(placedIn(design, comment), shown.panel === 'none' ? 'none' : 'comments', at.run ? LEFT_PLAY : {});
    } catch {
      // The mutation keeps the error, which the panel or the comment box shows.
    }
  };

  return {
    ...comments,
    ...approval,
    selected,
    select,
    writing,
    ...shown,
    close,
    newComment,
    composing,
    play: at.play,
    commentOn,
    toggle,
    inspecting: at.inspect === true,
    send,
    pin: !readOnly && !bare,
    marks: bare ? undefined : marksOf(design, comments.mine, pinned, selected, writing.draft),
  };
}

export type Reviewing = ReturnType<typeof useReviewing>;
