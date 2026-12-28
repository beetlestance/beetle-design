/* Inspect on a component's or a sheet's page. The page is read as a screen is; a part of it is
   commented on in its component's file (componentBoard.ts). */
import { useMemo } from 'react';
import type { PartRef } from '../../../frame/parts-protocol.js';
import { inFile, labelOf, type Staged } from './componentBoard.js';
import type { ComponentPage } from './componentSheets.js';
import { componentAt } from './inspectContent.js';
import { screenSubject, shownId, type Subject } from './inspectSubject.js';
import type { Design } from './model.js';
import { UsedBy } from './UsedBy.js';
import { holding } from './useInspect.js';
import { usePartInspect } from './usePartInspect.js';
import type { Reviewing } from './useReviewing.js';
import type { ReviewView } from './useReviewView.js';

/** An element a component draws, not what the page holds it in. */
const DRAWN = /^bdk(\d+)\//;

function subjectOf(design: Design, staged: Staged, page: ComponentPage, profile: string): Subject {
  // The page's content is what its uses read, which the design's own fixtures do not have.
  const board: Design = { ...staged.design, fixtures: { ...staged.design.fixtures, [profile]: staged.fixture } };
  delete board.folders;
  const subject = screenSubject(board, { id: staged.screen.id, title: page.title }, profile);
  return {
    ...subject,
    // The same element is drawn in every kind, so the list says which.
    label: (part) => {
      const kind = labelOf(staged, Number(DRAWN.exec(part.id)?.[1]));
      const name = subject.name(part) ?? `el:${shownId(part.id)}`;
      return `${name} (el:${shownId(part.id)}${kind && `, ${kind}`})`;
    },
    uses: (detail) => {
      const component = componentAt(board, detail)?.name;
      const shown = component !== undefined && page.names.includes(component);
      return component && <UsedBy {...{ design, component, profile, shown }} />;
    },
  };
}

export function useComponentInspect(at: {
  design: Design;
  view: ReviewView;
  staged: Staged;
  page: ComponentPage;
  reviewing: Reviewing;
  press: (kind: number) => void;
}) {
  const { design, view, staged, page, reviewing, press } = at;
  const profile = view.look.profile.id;
  const inspect = usePartInspect(view, `component ${page.key}`);
  const subject = useMemo(() => subjectOf(design, staged, page, profile), [design, staged, page, profile]);
  /** Comments on the part in its component's file, on the kind it was chosen in. */
  const comment = (part: PartRef) => {
    const found = inFile(staged, part);
    if (!found) return;
    press(found.kind);
    reviewing.commentOn({ ...found.anchor, copy: part.copy });
  };
  return {
    inspect: holding(inspect, (part) => DRAWN.test(part.id)),
    subject,
    onComment: reviewing.readOnly ? undefined : comment,
  };
}
