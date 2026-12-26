import type { ReviewModel } from './model.js';
import { PathBar } from './PathBar.js';
import { ScreenTabs } from './ScreenTabs.js';

/** The top row of Matrix and Checks: the path and the views. Inert while the guide is open. */
export function ScreenTop(props: { project: string; model: ReviewModel; guiding: boolean; onGuide: () => void }) {
  return (
    <header className="rv-top" inert={props.guiding}>
      <PathBar project={props.project} model={props.model} />
      <ScreenTabs onGuide={props.onGuide} />
    </header>
  );
}
