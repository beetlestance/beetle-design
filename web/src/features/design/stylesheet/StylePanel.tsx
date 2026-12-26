/* The right panel of a Stylesheet page: its Approve. */
import { ApproveFoot } from '../../../components/ApproveFoot.js';
import { useReadOnly } from '../../../app/account.js';
import { PartApproving } from '../partApproval.js';
import type { ReadyWorkspace } from '../workspace.js';
import { pageOfComponent, type Page } from './pages.js';

/** Whether the page has a panel: a Viewer and a variant take no decision. */
export const useStylePanel = ({ direction }: ReadyWorkspace) => !useReadOnly() && !direction;

export function StylePanel({ workspace, page }: { workspace: ReadyWorkspace; page: Page }) {
  const shown = Object.keys(workspace.design.components).filter(
    (name) => pageOfComponent(workspace.design, name) === page.id,
  );
  return (
    <PartApproving workspace={workspace} parts={[{ kind: 'page', name: page.id }]} commentsOn={shown}>
      <section className="rv-comments dz-comments" aria-label="Review">
        <div className="thread-head">
          <h2>{page.title}</h2>
        </div>
        <ApproveFoot />
      </section>
    </PartApproving>
  );
}
