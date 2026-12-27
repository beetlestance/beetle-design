/* Review's comments and findings at the top right, off while no case is on view. It also says where
   the previous and next arrows, a key or a decision went. */
import type { Unit } from '../sides/pairing.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { caseNews, useCaseNews } from './caseNews.js';
import type { DesignBeside } from './CommentsPanel.js';
import type { ReviewModel } from './model.js';
import type { Commenting } from './useCommenting.js';
import type { useLayers } from './useLayers.js';

export function ReviewTalk(props: {
  model: ReviewModel;
  work: Commenting;
  layers: ReturnType<typeof useLayers>;
  /** Every state in the side panel's order. */
  units: Unit[];
  /** The state on view, and the case on view in it. */
  current: string | undefined;
  shown: string | undefined;
  /** While comparing with the design: its comments on the state count too. */
  design: DesignBeside | undefined;
  /** Why a removed capture takes no comments. */
  removed: string | undefined;
}) {
  const { model, work, layers, units, current, shown, design, removed } = props;
  const index = units.findIndex((u) => u.key === current);
  const title = units[index]?.name;
  const news = useCaseNews(current ?? '', title ? caseNews(index + 1, units.length, title) : '');
  if (current === undefined) return <TalkButtons why="no case is on view" />;
  return (
    <TalkButtons
      comments={{
        count: work.open + (design?.count.open ?? 0),
        expanded: layers.panel === 'comments',
        lit: layers.panel === 'gone',
        why: removed,
        onToggle: () => layers.togglePanel('comments'),
      }}
      findings={{
        count: shown ? model.problemsOf(shown).findings.length : 0,
        expanded: layers.panel === 'findings',
        onToggle: () => layers.togglePanel('findings'),
      }}
    >
      <p role="status" className="sr-only">
        {news}
      </p>
    </TalkButtons>
  );
}
