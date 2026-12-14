import { tip } from '../../../components/HoverLabel.js';
import type { RefObject } from 'react';
import { Segment, Sep, Surrounds } from '../Dock.js';
import { FRAMES, SCALE_STEPS, type ViewPrefs } from '../useViewPrefs.js';
import { stepFrom } from './scale.js';

interface DockProps {
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  /** The thumbnail height on screen. */
  tile: number;
  filters: number;
  filtersOpen: boolean;
  onFilters: () => void;
  filtersButton: RefObject<HTMLButtonElement | null>;
}

/** Fit, then − and + from the size on screen. */
function ScaleChoice({ prefs, onPrefs, tile }: Pick<DockProps, 'prefs' | 'onPrefs' | 'tile'>) {
  return (
    <div className="seg" role="group" aria-label="Scale">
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

/** The Matrix view dock: filters, scale, framing and surround. */
export function MatrixDock(props: DockProps) {
  const { prefs, onPrefs, tile, filters, filtersOpen, onFilters, filtersButton } = props;
  const frames = { crop: 'Crop: fill each tile from the top', whole: 'Whole: the whole page, letterboxed' };
  return (
    <div className="rv-dock" role="group" aria-label="View" data-part="view">
      <button
        ref={filtersButton}
        type="button"
        className="dock-btn"
        {...tip('Filters (/): search and filter the cases')}
        aria-expanded={filtersOpen}
        aria-controls={filtersOpen ? 'matrix-filters' : undefined}
        onClick={onFilters}
      >
        {filters > 0 ? `Filters · ${filters}` : 'Filters'}
      </button>
      <Sep />
      <ScaleChoice prefs={prefs} onPrefs={onPrefs} tile={tile} />
      <Sep />
      <Segment
        label="Framing"
        choices={FRAMES.map((key) => ({
          key,
          label: key === 'crop' ? 'Crop' : 'Whole',
          title: frames[key],
          pressed: prefs.frame === key,
          onPick: () => onPrefs({ frame: key }),
        }))}
      />
      <Sep />
      <Surrounds value={prefs.surround} onPick={(surround) => onPrefs({ surround })} />
    </div>
  );
}
