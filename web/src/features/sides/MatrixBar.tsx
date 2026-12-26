/* The tools across the top of the Matrix, the same on both sides: scale, framing, magnifier,
   surround, then what is in the grid. Styles: styles/matrix.css. */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { tip } from '../../components/HoverLabel.js';
import { Segment } from '../../components/Segment.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { Surrounds } from '../review/Dock.js';
import { LoupeIcon } from '../review/matrix/LoupeIcon.js';
import { FRAMES, type Frame, type Surround } from '../review/useViewPrefs.js';

export interface Scale {
  fitted: boolean;
  onFit: () => void;
  onSmaller: () => void;
  onLarger: () => void;
  /** At the end of its range. */
  smallest?: boolean;
  largest?: boolean;
}

export interface Count {
  n: number;
  words: string;
  /** Where it is listed. */
  to?: string | undefined;
}

export const plural = (n: number, one: string) => (n === 1 ? one : `${one}s`);

const FRAME_WORDS: Record<Frame, [label: string, title: string]> = {
  crop: ['Crop', 'Crop: fill each cell from the top'],
  whole: ['Whole', 'Whole: the whole page, letterboxed'],
};

function ScaleChoice({ fitted, onFit, onSmaller, onLarger, smallest, largest }: Scale) {
  return (
    <Segment
      label="Scale"
      tray
      choices={[
        { key: 'fit', label: 'Fit', title: 'Fit: fill the width', pressed: fitted, onPick: onFit },
        {
          key: 'out',
          label: '−',
          title: 'Smaller (-)',
          pressed: false,
          disabled: smallest ?? false,
          onPick: onSmaller,
        },
        { key: 'in', label: '+', title: 'Larger (=)', pressed: false, disabled: largest ?? false, onPick: onLarger },
      ]}
    />
  );
}

function Counts({ lead, counts }: { lead: ReactNode; counts: Count[] }) {
  return (
    <p className="mx-counts" role="status">
      {lead}
      {counts.map(({ n, words, to }) => {
        const body = (
          <>
            <b>{n.toLocaleString()}</b> {words}
          </>
        );
        return to ? (
          <Link key={words} className="mx-count" to={to}>
            {body}
          </Link>
        ) : (
          <span key={words} className="mx-count">
            {body}
          </span>
        );
      })}
    </p>
  );
}

export function MatrixBar(props: {
  scale: Scale;
  frame: Frame;
  onFrame: (frame: Frame) => void;
  magnifier: boolean;
  onMagnifier: () => void;
  surround: Surround;
  onSurround: (surround: Surround) => void;
  /** Before the surround. */
  extra?: ReactNode;
  counts: Count[];
  /** Before the counts: what changed, while that is on. */
  lead?: ReactNode;
}) {
  return (
    <div className={`mx-tools${props.lead ? ' has-changes' : ''}`} role="group" aria-label="View">
      <ScaleChoice {...props.scale} />
      <Segment
        label="Framing"
        tray
        choices={FRAMES.map((key) => ({
          key,
          label: FRAME_WORDS[key][0],
          title: FRAME_WORDS[key][1],
          pressed: props.frame === key,
          onPick: () => props.onFrame(key),
        }))}
      />
      <button
        type="button"
        className="icon-btn"
        aria-label="Magnifier"
        aria-pressed={props.magnifier}
        {...tip('Magnifier (z): or hold ⌥ over a cell')}
        onClick={props.onMagnifier}
      >
        <LoupeIcon />
        <ShortLabel text="Magnifier" />
      </button>
      {props.extra}
      <Surrounds value={props.surround} onPick={props.onSurround} />
      <Counts lead={props.lead} counts={props.counts} />
    </div>
  );
}
