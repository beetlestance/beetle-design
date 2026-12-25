import { tip } from '../../../components/HoverLabel.js';
import type { RefObject } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShortLabel } from '../../../components/ShortLabel.js';
import { Segment } from '../../../components/Segment.js';
import { Surrounds } from '../Dock.js';
import type { ReviewModel, Viewport } from '../model.js';
import { withChange, type Screen } from '../ScreenTabs.js';
import { FRAMES, SCALE_STEPS, type ViewPrefs } from '../useViewPrefs.js';
import { stepFrom } from './scale.js';
import { ChangeCountsRow } from './ChangedSince.js';
import type { ChangeCounts } from '../compare/matching.js';

interface ToolsProps {
  model: ReviewModel;
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  /** The thumbnail height on screen. */
  tile: number;
  panelOpen: boolean;
  onPanel: () => void;
  panelButton: RefObject<HTMLButtonElement | null>;
  magnifier: boolean;
  onMagnifier: () => void;
  /** Viewports shot for under 5 % of the cases shown, and whether they are shown. */
  folded: Viewport[];
  unfolded: boolean;
  onFold: () => void;
  /** While Changed since is on: its counts lead the row, and the rest wrap. */
  changes?: ChangeCounts | undefined;
}

const PanelIcon = () => (
  <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M9 4v16" />
  </svg>
);

export const LoupeIcon = () => (
  <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.5-4.5M11 8.5v5M8.5 11h5" />
  </svg>
);

/** Fit, then − and + from the size on screen. */
function ScaleChoice({ prefs, onPrefs, tile }: Pick<ToolsProps, 'prefs' | 'onPrefs' | 'tile'>) {
  return (
    <div className="seg tray" role="group" aria-label="Scale">
      <button
        type="button"
        {...tip('Fit: fill the width')}
        aria-pressed={prefs.scale === 'fit'}
        onClick={() => onPrefs({ scale: 'fit' })}
      >
        Fit
      </button>
      <button
        type="button"
        {...tip('Smaller thumbnails (-)')}
        aria-label="Smaller thumbnails"
        disabled={tile <= SCALE_STEPS[0]}
        onClick={() => onPrefs({ scale: stepFrom(tile, -1) })}
      >
        −
      </button>
      <button
        type="button"
        {...tip('Larger thumbnails (=)')}
        aria-label="Larger thumbnails"
        disabled={tile >= (SCALE_STEPS.at(-1) ?? 0)}
        onClick={() => onPrefs({ scale: stepFrom(tile, 1) })}
      >
        +
      </button>
    </div>
  );
}

const plural = (n: number, one: string) => (n === 1 ? one : `${one}s`);

/** The bundle's counts, as the reference shows them across the top of the grid. Not scanned is
    not clean: scanned is always given out of every shot. Problems link to the screen that lists
    them: Coverage, or Findings. */
function BundleCounts({ model, changes }: { model: ReviewModel; changes?: ChangeCounts | undefined }) {
  const [params] = useSearchParams();
  const s = model.revision.summary;
  const count = (test: (p: ReturnType<ReviewModel['problemsOf']>) => boolean) =>
    model.cases.filter((c) => test(model.problemsOf(c.id))).length;
  const run = count((p) => p.changed.length > 0);
  const uncaptured = count((p) => p.notCaptured !== undefined);
  const known = count((p) => p.known);
  const unlisted = count((p) => p.unlisted);
  // A run has no case list: its counts are changed in the run and not captured, not known issues
  // and unlisted cases, unless the bundle has them.
  const items: [string, string, Screen | undefined, boolean][] = [
    [s.cases.toLocaleString(), plural(s.cases, 'case'), undefined, true],
    [s.shots.toLocaleString(), plural(s.shots, 'shot'), undefined, true],
    [run.toLocaleString(), 'changed in run', 'checks', !model.caseList || run > 0],
    [s.missingShots.toLocaleString(), 'missing', 'checks', true],
    [uncaptured.toLocaleString(), 'not captured', 'checks', !model.caseList || uncaptured > 0],
    [known.toLocaleString(), plural(known, 'known issue'), 'checks', model.caseList || known > 0],
    [unlisted.toLocaleString(), 'not in case list', 'checks', model.caseList || unlisted > 0],
    [`${s.scannedShots.toLocaleString()}/${s.shots.toLocaleString()}`, 'scanned', 'checks', true],
    [s.findings.toLocaleString(), plural(s.findings, 'finding'), 'checks', true],
  ];
  return (
    <p className="mx-counts">
      {changes && <ChangeCountsRow counts={changes} />}
      {items
        .filter(([, , , shown]) => shown)
        .map(([n, text, screen]) => {
          const body = (
            <>
              <b>{n}</b> {text}
            </>
          );
          return screen ? (
            <Link key={text} className="mx-count" to={`?${withChange(params, { view: screen }).toString()}`}>
              {body}
            </Link>
          ) : (
            <span key={text} className="mx-count">
              {body}
            </span>
          );
        })}
    </p>
  );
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

/** Matrix's tools across the top of the grid (design reference): the filter panel, scale,
    framing, magnifier, more viewports and surround, then the bundle's counts. */
export function MatrixTools(props: ToolsProps) {
  const { model, prefs, onPrefs, tile, panelOpen, onPanel, panelButton, magnifier, onMagnifier } = props;
  const frames = { crop: 'Crop: fill each tile from the top', whole: 'Whole: the whole page, letterboxed' };
  return (
    <div className={`mx-tools${props.changes ? ' has-changes' : ''}`} role="group" aria-label="View">
      <button
        ref={panelButton}
        type="button"
        className="icon-btn mx-panel-btn"
        aria-label="Filters"
        {...tip('Filters (/): search and filter the cases')}
        aria-expanded={panelOpen}
        aria-controls="matrix-filters"
        onClick={onPanel}
      >
        <PanelIcon />
        <ShortLabel text="Filters" />
      </button>
      <ScaleChoice prefs={prefs} onPrefs={onPrefs} tile={tile} />
      <Segment
        label="Framing"
        tray
        choices={FRAMES.map((key) => ({
          key,
          label: key === 'crop' ? 'Crop' : 'Whole',
          title: frames[key],
          pressed: prefs.frame === key,
          onPick: () => onPrefs({ frame: key }),
        }))}
      />
      <button
        type="button"
        className="icon-btn"
        aria-label="Magnifier"
        aria-pressed={magnifier}
        {...tip('Magnifier (z): or hold ⌥ over a thumbnail')}
        onClick={onMagnifier}
      >
        <LoupeIcon />
        <ShortLabel text="Magnifier" />
      </button>
      {props.folded.length > 0 && <FoldChip folded={props.folded} unfolded={props.unfolded} onFold={props.onFold} />}
      <Surrounds value={prefs.surround} onPick={(surround) => onPrefs({ surround })} />
      <BundleCounts model={model} changes={props.changes} />
    </div>
  );
}
