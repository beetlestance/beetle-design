/* Review's comments and findings at the top right, off while no case is on view. It also says where
   the previous and next arrows, a key or a decision went. */
import type { Unit } from '../sides/pairing.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { caseNews, useCaseNews } from './caseNews.js';
import type { DesignBeside } from './CommentsPanel.js';
import type { ReviewModel } from './model.js';
import type { Commenting } from './useCommenting.js';
import type { useLayers } from './useLayers.js';

/** What the two buttons count, on the side of the panel on view: the screen's, else the state's. */
function countsOf({ model, work, shown, design, screen }: Props) {
  const own = screen ?? { open: work.open, findings: shown ? model.problemsOf(shown).findings.length : 0 };
  return { comments: own.open + (design?.count.open ?? 0), findings: own.findings };
}

interface Props {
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
  /** The whole screen's counts, while the panel is about the screen. */
  screen: { open: number; findings: number } | undefined;
}

export function ReviewTalk(props: Props) {
  const { layers, units, current, removed } = props;
  const counts = countsOf(props);
  const index = units.findIndex((u) => u.key === current);
  const title = units[index]?.name;
  const news = useCaseNews(current ?? '', title ? caseNews(index + 1, units.length, title) : '');
  if (current === undefined) return <TalkButtons why="no case is on view" />;
  return (
    <TalkButtons
      comments={{
        count: counts.comments,
        expanded: layers.panel === 'comments',
        lit: layers.panel === 'gone',
        why: removed,
        onToggle: () => layers.togglePanel('comments'),
      }}
      findings={{
        count: counts.findings,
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
