/* Review's side panel while comparing with the design: the same screens and themes; comments are
   made back on the screenshot alone. */
import { useState } from 'react';
import type { CaseSide } from '../CaseSide.js';
import type { ReviewModel } from '../model.js';
import { caseReview } from '../reviewState.js';
import { ScreenPanel } from '../ScreenPanel.js';
import { useScreenGroups } from '../screens.js';
import { shotAt } from '../selection.js';
import { useReviewFile } from '../useReview.js';
import type { Selection } from '../useSelection.js';

export function AgainstPanel({ model, side, sel }: { model: ReviewModel; side: CaseSide; sel: Selection }) {
  const [needs, setNeeds] = useState(false);
  const file = useReviewFile(model.project.id, model.revision.id).data?.value;
  const { shot } = sel;
  const to = (skin: string) => shot && shotAt(model, shot, skin, shot.viewport);
  const theme = {
    list: model.skins.map(({ id, label }) => ({ id, label, has: to(id) !== undefined })),
    current: shot?.skin,
    onPick: (id: string) => {
      const next = to(id);
      if (next) sel.pickShot(next);
    },
  };
  return (
    <ScreenPanel
      groups={useScreenGroups(model)}
      current={side.key}
      reviewOf={(id) => caseReview(model, file, id)}
      onPick={side.open}
      theme={theme}
      needs={needs}
      onNeeds={setNeeds}
      open={false}
      onClose={() => undefined}
    />
  );
}
