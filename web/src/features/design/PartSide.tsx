/* The right panel of a component or a Stylesheet page: Inspect has it while it is on, as on a
   screen. */
import type { ReactNode } from 'react';
import type { PartRef } from '../../../frame/parts-protocol.js';
import { InspectPanel } from './InspectPanel.js';
import type { Subject } from './inspectSubject.js';
import type { Inspecting } from './useInspect.js';
import type { Reviewing } from './useReviewing.js';
import type { ReviewView } from './useReviewView.js';

export interface PartInspecting {
  inspect: Inspecting;
  subject: Subject;
  /** Absent for one who writes nothing. */
  onComment: ((part: PartRef) => void) | undefined;
}

/** Inspect's state on a part's stage, only while it is on. */
export const whileOn = (inspected: PartInspecting | undefined) =>
  inspected?.inspect.on ? inspected.inspect : undefined;

export function PartSide(props: {
  inspected: PartInspecting;
  reviewing: Reviewing;
  view: ReviewView;
  /** The panel there is otherwise. */
  children: ReactNode;
}) {
  const { inspected, reviewing, view, children } = props;
  if (!inspected.inspect.on || reviewing.panel === 'none') return children;
  return <InspectPanel {...inspected} onHide={() => reviewing.setPanel('none')} onGo={view.visit} />;
}
