/* The implementation's Matrix tools: the shared bar with the screenshots' scale and counts, and the
   viewports shot for few cases. */
import { useSearchParams } from 'react-router-dom';
import { movingCells } from '../../../components/boardMoves.js';
import { tip } from '../../../components/HoverLabel.js';
import { MatrixBar, plural, type Count } from '../../sides/MatrixBar.js';
import type { ChangeCounts } from '../compare/matching.js';
import type { ReviewModel, Viewport } from '../model.js';
import { withChange } from '../ScreenTabs.js';
import { SCALE_STEPS, type ViewPrefs } from '../useViewPrefs.js';
import { ChangeCountsRow } from './ChangedSince.js';
import { stepFrom } from './scale.js';

interface ToolsProps {
  model: ReviewModel;
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  /** The thumbnail height on screen. */
  tile: number;
  magnifier: boolean;
  onMagnifier: () => void;
  /** Viewports shot for under 5 % of the cases shown, and whether they are shown. */
  folded: Viewport[];
  unfolded: boolean;
  onFold: () => void;
  /** While Changed since is on: its counts lead the row, and the rest wrap. */
  changes?: ChangeCounts | undefined;
}

/** The revision's counts, in the words the design's Matrix uses. Not scanned is not clean. */
function useCounts(model: ReviewModel): Count[] {
  const [params] = useSearchParams();
  const s = model.revision.summary;
  const checks = `?${withChange(params, { view: 'checks' }).toString()}`;
  const screens = new Set(model.cases.map((c) => c.section)).size;
  const unscanned = s.shots - s.scannedShots;
  return [
    { n: screens, words: plural(screens, 'screen') },
    { n: s.cases, words: plural(s.cases, 'state') },
    { n: s.findings, words: plural(s.findings, 'finding'), to: checks },
    { n: unscanned, words: 'not scanned', to: checks },
  ];
}

/** The fold toggle: viewports with shots for under 5 % of the cases shown. */
function FoldChip({ folded, unfolded, onFold }: Pick<ToolsProps, 'folded' | 'unfolded' | 'onFold'>) {
  const names = folded.map((v) => v.label).join(', ');
  return (
    <button
      type="button"
      className="chip"
      aria-pressed={unfolded}
      {...tip(`More viewports: under 5% of the cases shown, ${names}`)}
      onClick={onFold}
    >
      More viewports: {names}
    </button>
  );
}

export function MatrixTools(props: ToolsProps) {
  const { model, prefs, onPrefs, tile, changes } = props;
  const counts = useCounts(model);
  return (
    <MatrixBar
      scale={{
        fitted: prefs.scale === 'fit',
        onFit: movingCells(() => onPrefs({ scale: 'fit' })),
        onSmaller: movingCells(() => onPrefs({ scale: stepFrom(tile, -1) })),
        onLarger: movingCells(() => onPrefs({ scale: stepFrom(tile, 1) })),
        smallest: tile <= SCALE_STEPS[0],
        largest: tile >= (SCALE_STEPS.at(-1) ?? 0),
      }}
      frame={prefs.frame}
      onFrame={(frame) => onPrefs({ frame })}
      magnifier={props.magnifier}
      onMagnifier={props.onMagnifier}
      surround={prefs.surround}
      onSurround={(surround) => onPrefs({ surround })}
      extra={
        props.folded.length > 0 && <FoldChip folded={props.folded} unfolded={props.unfolded} onFold={props.onFold} />
      }
      counts={counts}
      lead={changes && <ChangeCountsRow counts={changes} />}
    />
  );
}
