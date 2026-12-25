import { useReadOnly } from '../../app/account.js';
import { ReadOnlyPill } from '../../components/ReadOnly.js';
import type { ReviewModel } from './model.js';
import { MoreMenu } from './MoreMenu.js';
import { PathBar } from './PathBar.js';
import { ScreenTabs, useScreen } from './ScreenTabs.js';
import { SideToggle } from '../sides/SideToggle.js';

/** The top row of Matrix, Coverage and Findings: the path, the screens and, for a Viewer, the Read
    only note in its own pill where Review has its loop (decision 022). Inert while the guide is open. */
export function ScreenTop(props: { project: string; model: ReviewModel; guiding: boolean; onGuide: () => void }) {
  const readOnly = useReadOnly();
  const [view] = useScreen();
  return (
    <header className="rv-top" inert={props.guiding}>
      <PathBar
        project={props.project}
        model={props.model}
        detailsOpen={false}
        onDetails={() => undefined}
        screens={<SideToggle narrow place={{ side: 'implementation', view }} />}
        more={<MoreMenu project={props.project} model={props.model} onGuide={props.onGuide} />}
      />
      <ScreenTabs onGuide={props.onGuide}>{readOnly && <ReadOnlyPill />}</ScreenTabs>
    </header>
  );
}
