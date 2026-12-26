/* Approving the state on view at the version on screen, and why it cannot be. */
import { useState } from 'react';
import { useReadOnly } from '../../app/account.js';
import { isUnfixed } from './places.js';
import { useReviewWrites } from './reviewData.js';
import { comboKey } from './useCoverage.js';
import type { Comments, Looked } from './useReviewing.js';
import { undecidable, versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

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
export function useApproval(workspace: ReadyWorkspace, at: Looked, shown: Comments) {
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
