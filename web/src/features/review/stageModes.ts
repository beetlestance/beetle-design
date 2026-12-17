/* The Comparison tray's choices for a shot when not comparing revisions: its failed comparison's
   images when it has them, else its board and other skin. Both skins also shows a skin that is
   missing the shot. */
import { boardModes, evidenceModes, type ModeOption } from './compare/modes.js';
import type { Missing, ReviewModel, Shot } from './model.js';
import { labelOf, otherSkin } from './selection.js';

/** A skin this shot's case expects at its viewport and lacks, while this skin has it. */
export const missingSkin = (model: ReviewModel, shot: Shot): Missing | undefined =>
  model.problemsOf(shot.case).missing.find((m) => m.viewport === shot.viewport && m.skin !== shot.skin);

export function stageModes(model: ReviewModel, shot: Shot): ModeOption[] {
  const evidence = model.evidence(shot);
  if (evidence?.actual) return evidenceModes(evidence.diff !== undefined, labelOf(model.skins, shot.skin));
  const other = otherSkin(model, shot) !== undefined || missingSkin(model, shot) !== undefined;
  return boardModes(model.board(shot.case, shot.viewport) !== undefined, other);
}
