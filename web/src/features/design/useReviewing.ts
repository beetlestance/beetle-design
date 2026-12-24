/* Commenting and deciding on the screen under review: the panel, the selected comment (in the
   link), the comment being written, and the screen's decision. */
import { useState } from 'react';
import type { DesignComment } from '@beetle-design/contracts';
import { useSearchParams, useNavigate } from 'react-router-dom';
import type { Anchor, Hit } from '../../../frame/protocol.js';
import { useReadOnly } from '../../app/account.js';
import { thisBrowser } from '../../app/browser.js';
import type { Marks } from './FrameMarks.js';
import type { ScreenDef, StateDef } from './model.js';
import { useDesignReview, useReviewWrites } from './reviewData.js';
import { carried, screenPath, useQueryChange, type Change } from './view.js';
import { undecidable } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

export interface Draft {
  screen: string;
  /** Request changes with this comment once it is made. */
  changes: boolean;
  /** Undefined until a press on the frame or the element list says which. */
  hit: Hit | undefined;
}

export interface Looked {
  screen: ScreenDef;
  state: StateDef;
  run: boolean;
  look: { skin: { id: string }; viewport: { id: string }; profile: { id: string } };
}

/** The side panel, in the link: comments and checks share its place. */
export type Panel = 'comments' | 'checks' | 'none';

export const isOpen = (c: DesignComment) => c.status === 'open' || c.status === 'reopened';

/** Where the comments are shown when it is not Review: which panel is open, and how to get to a
    comment of another screen. */
export interface Host {
  panel: Panel;
  setPanel: (next: Panel) => void;
  goTo: (screen: string, change: Change) => void;
}

/** This screen's comments, numbered in the order made, and those of other screens. */
function useComments(workspace: ReadyWorkspace, screen: string, enabled: boolean) {
  const review = useDesignReview(workspace.project, workspace.direction?.id, enabled);
  const all = review.data?.comments ?? [];
  return {
    people: review.data?.people,
    mine: all.filter((c) => c.screen === screen),
    others: all.filter((c) => c.screen !== screen),
    decision: review.data?.decisions.find((d) => d.screen === screen),
    failed: review.isError && !review.data,
  };
}

/** The selected comment lives in the link; choosing one shows its state, on its screen. */
function useSelected(project: string, at: Looked, host: Host | undefined) {
  const [params, change] = useQueryChange();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const select = (comment: DesignComment, panel: Panel = 'comments') => {
    const next: Change = { comment: comment.id, state: comment.state, panel };
    if (comment.screen === at.screen.id) return change(next);
    if (host) return host.goTo(comment.screen, next);
    void navigate(screenPath(project, comment.screen) + carried(search, next));
  };
  return { selected: params.get('comment') ?? undefined, select };
}

const marksOf = (mine: DesignComment[], selected: string | undefined, draft: Draft | undefined): Marks => ({
  pins: mine.map((c, i) => ({
    ...c.element,
    comment: c.id,
    n: i + 1,
    status: c.status,
    selected: c.id === selected,
  })),
  draft: draft?.hit,
  boxes: [],
});

function useDraft(screen: string, run: boolean) {
  const [draft, setDraft] = useState<Draft>();
  // A draft belongs to the screen it was started on, and Run hides it.
  const current = draft?.screen === screen && !run ? draft : undefined;
  const [missed, setMissed] = useState(false);
  return {
    draft: current,
    missed,
    start: (changes: boolean, hit?: Hit) => {
      setMissed(false);
      setDraft({ screen, changes, hit });
    },
    close: () => setDraft(undefined),
    pick: (hit: Hit | null) => {
      setMissed(hit === null);
      if (hit) setDraft({ screen, changes: current?.changes ?? false, hit });
    },
    choose: (anchor: Anchor) => current && setDraft({ ...current, hit: { ...anchor, fx: 0.5, fy: 0.5 } }),
  };
}

type Verdict = 'approved' | 'changes';

/** The screen's decision at the version on screen: only a named version takes one. */
function useDecisions(workspace: ReadyWorkspace, screen: string, shown: ReturnType<typeof useComments>) {
  const { answer, version, design, project } = workspace;
  const viewer = useReadOnly();
  const { direction } = workspace;
  // A used or closed direction is read, never written.
  const readOnly = viewer || (direction !== undefined && direction.state !== 'open');
  const writes = useReviewWrites(project, direction?.id);
  const draftReason = undecidable(answer.versions, version);

  const decide = (decision: Verdict, comment?: string) =>
    writes.decide.mutateAsync({
      screen,
      request: { decision, version: design.versionId, ...(comment ? { comment } : {}) },
    });

  const isDecided = (decision: Verdict) =>
    shown.decision?.decision === decision && shown.decision.version === design.versionId;

  /** False when nothing may be decided; a decision already made at this version is removed. */
  const press = (decision: Verdict) => {
    // A direction takes no decision: it is used or it is not.
    if (direction || readOnly || draftReason || writes.saving) return false;
    if (!isDecided(decision)) return true;
    writes.decide.mutate({ screen, request: null });
    return false;
  };

  return { readOnly, writes, draftReason, decide, isDecided, press };
}

/** How the screen on view was drawn, kept with a comment on it. */
const seenAt = ({ look }: Looked) => ({
  skin: look.skin.id,
  viewport: look.viewport.id,
  profile: look.profile.id,
  browser: thisBrowser,
});

const narrow = () => window.matchMedia('(max-width: 760px)').matches;

/** The panel and the finding chosen in it, both in the link. */
function usePanel() {
  const [params, change] = useQueryChange();
  const asked = params.get('panel');
  const panel: Panel =
    asked === 'comments' || asked === 'checks' || asked === 'none' ? asked : narrow() ? 'none' : 'comments';
  return {
    panel,
    setPanel: (next: Panel) => change({ panel: next }),
    finding: params.get('finding') ?? undefined,
    selectFinding: (finding: string | undefined) => change({ finding, panel: 'checks', try: undefined }),
  };
}

export function useReviewing(workspace: ReadyWorkspace, at: Looked, host?: Host, enabled = true) {
  const { project, design } = workspace;
  const screen = at.screen.id;
  const comments = useComments(workspace, screen, enabled);
  const { selected, select } = useSelected(project, at, host);
  const writing = useDraft(screen, at.run);
  const { press, decide, ...decisions } = useDecisions(workspace, screen, comments);
  const { readOnly, writes } = decisions;
  const own = usePanel();
  const shown = host ? { ...own, panel: host.panel, setPanel: host.setPanel } : own;
  const [choosing, setChoosing] = useState(false);

  const close = () => {
    writing.close();
    setChoosing(false);
    writes.reset();
  };

  const approve = () => {
    if (press('approved')) void decide('approved').catch(() => undefined);
  };

  /** Request changes needs a comment: one of the open ones, or a new one. */
  const requestChanges = () => {
    if (!press('changes')) return;
    close();
    if (comments.mine.some(isOpen)) setChoosing(true);
    else writing.start(true);
  };

  const newComment = () => {
    if (readOnly || at.run) return;
    setChoosing(false);
    writing.start(false);
  };

  const send = async (text: string, changes: boolean) => {
    const hit = writing.draft?.hit;
    if (!hit) return;
    try {
      const comment = await writes.add.mutateAsync({
        screen,
        state: at.state.id,
        version: design.versionId,
        element: { file: hit.file, id: hit.id, fx: hit.fx, fy: hit.fy },
        look: seenAt(at),
        text,
      });
      writing.close();
      select(comment, shown.panel === 'none' ? 'none' : 'comments');
      if (changes) await decide('changes', comment.id);
    } catch {
      // The mutation keeps the error, which the panel or the comment box shows.
    }
  };

  const changesWith = (comment: string) => {
    setChoosing(false);
    void decide('changes', comment).catch(() => undefined);
  };

  return {
    ...comments,
    ...decisions,
    selected,
    select,
    writing,
    ...shown,
    choosing,
    close,
    approve,
    requestChanges,
    newComment,
    send,
    changesWith,
    pin: !readOnly && !at.run,
    marks: at.run ? undefined : marksOf(comments.mine, selected, writing.draft),
  };
}

export type Reviewing = ReturnType<typeof useReviewing>;
