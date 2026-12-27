/* Commenting on the screen under review, and approving its state on view: the panel, the selected comment (in the
   link), the comment being written, and the state's status. */
import { onAScreen, type DesignCommentRequest, type DesignReviewResponse } from '@beetle-design/contracts';
import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import type { Anchor, Hit } from '../../../frame/protocol.js';
import { thisBrowser } from '../../app/browser.js';
import { useResolvedPin } from '../../components/resolved.js';
import { decisionFor } from './decision.js';
import { useApproval } from './useApproval.js';
import type { Marks } from './FrameMarks.js';
import type { ScreenDef, StateDef } from './model.js';
import type { Move } from './moves.js';
import { statesOf } from './places-named.js';
import type { Play } from './usePlay.js';
import { listedAt, onRowSaid, rowIn, withRow } from './listRows.js';
import { onPart, partName } from './partName.js';
import { changedBy } from './partStands.js';
import { isResolved, placedIn, strays, type Placed } from './places.js';
import { useDesignReview } from './reviewData.js';
import { carried, screenPath, useQueryChange, type Change } from './view.js';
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

/** A Stylesheet page on the stage: its comments, and what one pressed there is on. */
export interface OnPage {
  /** What a draft belongs to. */
  key: string;
  holds: (placed: Placed) => boolean;
  said: (hit: Hit) => Pick<DesignCommentRequest, 'element' | 'component' | 'variant' | 'style'>;
}

export interface Looked {
  /** A Stylesheet page is on the stage, with `screen` and `state` saying only where from. */
  page?: OnPage | undefined;
  /** The component on the stage: the comments are its own, and `screen` and `state` say where its
      drawing takes its content from. */
  component?: Component | undefined;
  screen: ScreenDef;
  state: StateDef;
  /** No state of the screen is on the stage: the comments are all of the screen's. */
  stateless?: boolean;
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
  /** Where the chosen comment is kept when it is not the link. */
  selection?: { selected: string | undefined; select: (placed: Placed, panel?: Panel) => void } | undefined;
}

/** Where the state on view stands: its status, its approval, and whether that did not carry to the
    version on screen. */
const standingAt = (review: DesignReviewResponse | undefined, screen: string, state: string) => ({
  place: `${screen}/${state}`,
  status: review?.stateStatuses[screen]?.[state] ?? 'undecided',
  decision: decisionFor(review?.decisions, screen, state),
  lapsed: review?.lapsedStates[screen]?.includes(state) === true,
  settled: changedBy(review, screen, state),
});

/** Whether a comment counts on the state: it was made there, or its fix says the answer is there. */
const onState = ({ comment, spot }: Placed, screen: string, state: string) =>
  [comment, spot].some((at) => at.screen === screen && at.state === state);

interface Shown {
  screen: string;
  state: string;
  /** The screen's states, the first the default; undefined where all of its comments are shown. */
  states: string[] | undefined;
  page: OnPage | undefined;
  /** The components on the stage. */
  components: string[] | undefined;
}

/** The page's or the component's comments, or else those of the state; `all` has those of what is
    gone. */
function commentsFor(all: Placed[], { screen, state, states, page, components }: Shown) {
  const alone = page
    ? all.filter(page.holds)
    : components && all.filter((p) => components.includes(p.comment.component ?? ''));
  if (alone) return { here: alone.filter((p) => p.lacks !== 'screen'), said: [], all };
  const screens = all.filter((p) => onAScreen(p.comment));
  const said = screens.filter((p) => onState(p, screen, state));
  const own = screens.filter((p) => p.lacks !== 'screen' && p.spot.screen === screen);
  return { here: own.filter((p) => states === undefined || said.includes(p) || strays(p, states, state)), said, all };
}

/** The comments by where they are in the version on screen: this state's or component's, numbered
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

export type Comments = ReturnType<typeof useComments>;

/** What the Comments tab counts: this state's comments that are not resolved. */
export const unresolvedHere = ({ mine, earlier }: Pick<Comments, 'mine' | 'earlier'>) =>
  [...mine, ...earlier].filter((p) => !isResolved(p)).length;

/** On a sheet, choosing a comment goes to its own component. */
const goingTo = ({ sheet }: Component, { component }: Placed['comment']): Change =>
  sheet && component !== undefined ? { component } : {};

/** What choosing a comment changes where no screen is on the stage; undefined on a screen. */
function aloneOn({ page, component }: Looked, { comment, lacks }: Pick<Placed, 'comment' | 'lacks'>, panel: Panel) {
  if (page) return { panel: lacks === 'screen' ? 'gone' : panel };
  return component && { panel, ...goingTo(component, comment) };
}

/** The selected comment lives in the link; choosing one shows its state, on its screen. */
function useSelected(project: string, at: Looked, host: Host | undefined) {
  const [params, change] = useQueryChange();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const select = ({ comment, spot, lacks }: Placed, panel: Panel = 'comments', also: Change = {}) => {
    const alone = aloneOn(at, { comment, lacks }, panel);
    if (alone) return change({ ...also, comment: comment.id, ...alone });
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
  return host?.selection ?? { selected: params.get('comment') ?? undefined, select };
}

/** A comment's pin, on the content set on view; none for one on a list's row that is not there. */
function pinOf(design: ReadyWorkspace['design'], profile: string, { comment, spot, noRow }: Placed) {
  const { file, id, fx, fy, row } = spot.element;
  const element = { file, id, fx, fy };
  const said = onPart(partName(design, element, comment.look.profile, spot.screen), id);
  if (!row) return { ...element, on: said };
  const listed = noRow ? undefined : listedAt(design, element, { screen: spot.screen, profile });
  const index = rowIn(listed, row, profile === comment.look.profile);
  return listed && index !== undefined ? { ...element, row: index, on: onRowSaid(said, listed, index + 1) } : undefined;
}

/** A pin for each of this state's comments, numbered in the order made. A resolved one keeps its
    number and has its pin only while `pinned` says so. */
const marksOf = (
  { design, profile }: { design: ReadyWorkspace['design']; profile: string },
  mine: Placed[],
  pinned: (id: string) => boolean,
  selected: string | undefined,
  draft: Draft | undefined,
): Marks => ({
  pins: mine
    .flatMap((placed, i) => {
      const { id, status } = placed.comment;
      const pin = pinOf(design, profile, placed);
      return pin ? { ...pin, comment: id, n: i + 1, status, selected: id === selected } : [];
    })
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

const LEFT_PLAY: Change = { run: undefined, as: undefined, back: undefined };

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

/** The element pressed as a comment keeps it, with its row when it is in a list. */
function elementOf(design: ReadyWorkspace['design'], at: Looked, { file, id, fx, fy, row }: Hit) {
  return withRow(design, { file, id, fx, fy }, { screen: at.screen.id, profile: at.look.profile.id }, row);
}

/** The new comment as it is sent: where it is pinned, what was on view and the move it is about. */
function requestOf(
  design: ReadyWorkspace['design'],
  at: Looked,
  { hit, move }: { hit: Hit; move?: Move | undefined },
  text: string,
) {
  return {
    screen: at.screen.id,
    state: at.state.id,
    version: design.versionId,
    ...(at.page?.said(hit) ?? {
      ...onComponentSaid(at, hit.file),
      element: elementOf(design, at, hit),
    }),
    look: seenAt(at),
    text,
    ...(move && { move }),
  };
}

const ON_SCREEN: readonly Panel[] = ['comments', 'checks', 'gone', 'none'];
const ON_COMPONENT: readonly Panel[] = ['uses', 'comments', 'gone', 'none'];
const ON_PAGE: readonly Panel[] = ['comments', 'gone', 'none'];

/** What is on the stage, which says which panels there are. */
type On = 'screen' | 'component' | 'page';

function panelsOn(on: On, comparing: boolean): readonly Panel[] {
  if (on === 'component') return ON_COMPONENT;
  if (on === 'page') return ON_PAGE;
  return comparing ? [...ON_SCREEN, 'changes'] : ON_SCREEN;
}

/** The panel the link names. Else a screen's comments, its changes while it is compared with an
    earlier version, and a component's uses unless the link names one of its comments. */
function panelOf(params: URLSearchParams, on: On): Panel {
  const comparing = params.has('against');
  const found = panelsOn(on, comparing).find((p) => p === params.get('panel'));
  if (found) return found;
  if (on === 'component' && !params.has('comment')) return 'uses';
  return on === 'screen' && comparing ? 'changes' : 'comments';
}

/** The panel and the finding chosen in it, both in the link. Asking for a panel's list ends
    Inspect, which has the panel while it is on. */
function usePanel(on: On) {
  const [params, change] = useQueryChange();
  const panel = panelOf(params, on);
  return {
    panel,
    setPanel: (next: Panel) => change(next === 'none' ? { panel: next } : { panel: next, inspect: undefined }),
    finding: params.get('finding') ?? undefined,
    selectFinding: (finding: string | undefined) => change({ finding, panel: 'checks', break: undefined }),
  };
}

/** The components whose comments are on view, and what a draft belongs to: the page, whichever of a
    sheet's components it is pinned to. */
function stagedFor({ component, page, screen }: Looked) {
  if (page) return { components: undefined, drafts: page.key, on: 'page' as const };
  if (!component) return { components: undefined, drafts: screen.id, on: 'screen' as const };
  const { name, sheet } = component;
  return { components: sheet?.names ?? [name], drafts: `components/${sheet?.key ?? name}`, on: 'component' as const };
}

export function useReviewing(workspace: ReadyWorkspace, at: Looked, host?: Host, enabled = true) {
  const { project, design } = workspace;
  const screen = at.screen.id;
  const { components, drafts, on } = stagedFor(at);
  const states = at.stateless ? undefined : statesOf(at.screen);
  const comments = useComments(workspace, { screen, state: at.state.id, states, page: at.page, components }, enabled);
  const pinned = useResolvedPin();
  const { selected, select } = useSelected(project, at, host);
  const writing = useDraft(drafts, at);
  /** A comment being written on a paused move of Play: the page takes it as in Comment. */
  const composing = at.run && writing.draft !== undefined;
  // In Run the page is live, and in Inspect a press is Inspect's: neither shows pins.
  const bare = (at.run && !composing) || at.inspect === true;
  const approval = useApproval(workspace, at, comments);
  const { readOnly, writes } = approval;
  const own = usePanel(on);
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
    else if (bare) change({ run: undefined, as: undefined, inspect: undefined });
    else if (!readOnly) writing.start();
  };

  /** Comments on a part Inspect has chosen. */
  const commentOn = (anchor: Anchor & { copy?: number }) => {
    change({ run: undefined, as: undefined, inspect: undefined, panel: 'comments' });
    writing.start({ file: anchor.file, id: anchor.id, fx: 0.5, fy: 0.5, row: anchor.copy });
  };

  const toggle = (panel: Panel) => shown.setPanel(!at.inspect && shown.panel === panel ? 'none' : panel);

  const send = async (text: string) => {
    const { hit, move } = writing.draft ?? {};
    if (!hit) return;
    try {
      const comment = await writes.add.mutateAsync(requestOf(design, at, { hit, move }, text));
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
    marks: bare
      ? undefined
      : marksOf({ design, profile: at.look.profile.id }, comments.mine, pinned, selected, writing.draft),
  };
}

export type Reviewing = ReturnType<typeof useReviewing>;
