/* Review's side panel: the shared screens tree with the theme of the screenshot, and under it the
   comments on screens that are gone and Export comments. */
import { ChoiceOff, ListChoice } from '../../components/PanelChoice.js';
import { ScreenTree } from '../../components/ScreenTree.js';
import type { Steps } from '../../components/StateSteps.js';
import { CASE_CHOICES, type CaseList } from './useCaseList.js';

export interface PanelTheme {
  list: { id: string; label: string; has: boolean }[];
  current: string | undefined;
  onPick: (id: string) => void;
}

interface PanelProps {
  list: CaseList;
  theme: PanelTheme;
  /** Open comments on screens the revision no longer has. */
  gone?: number;
  goneOpen?: boolean;
  onGone?: () => void;
  onExport?: () => void;
  steps: Steps;
}

/** Under the list: the comments on screens that are gone, and Export comments. */
function Foot(props: Pick<PanelProps, 'gone' | 'goneOpen' | 'onGone' | 'onExport'>) {
  const { gone = 0, goneOpen, onGone, onExport } = props;
  return (
    <div className="st-foot is-end">
      {gone > 0 && (
        <button type="button" className="dz-gone st-row" aria-expanded={goneOpen} onClick={onGone}>
          <span className="cm-dot" aria-hidden="true" />
          {gone === 1 ? '1 comment on a screen that is gone' : `${gone} comments on screens that are gone`}
        </button>
      )}
      {onExport && (
        <button type="button" className="btn ghost" onClick={onExport}>
          Export comments
        </button>
      )}
    </div>
  );
}

/** The shared screens tree with the screenshots' theme and marks. */
export function ScreenPanel(props: PanelProps) {
  const { theme, list } = props;
  return (
    <ScreenTree
      screens={list.screens}
      since={list.since}
      choice={list.choice}
      onChoice={list.onChoice}
      choices={CASE_CHOICES}
      badge
      selects={
        <>
          {theme.list.length > 1 && (
            <ListChoice
              label="Theme"
              icon="skins"
              value={theme.current ?? ''}
              choices={theme.list.filter((t) => t.has)}
              onPick={theme.onPick}
            />
          )}
          <ChoiceOff label="Content" icon="lines" why="it is of the design alone" />
        </>
      }
      foot={<Foot {...props} />}
      steps={props.steps}
    />
  );
}
