import { tip } from '../../components/HoverLabel.js';
import { useEffect, type CSSProperties, type MouseEvent } from 'react';
import type { Pin } from './Composer.js';
import type { Shot } from './model.js';
import { clampPin } from './pinPlace.js';
import { PinPlacer } from './PinPlacer.js';
import type { PinPlacing } from './usePinPlacing.js';
import type { ReviewComment } from './reviewState.js';

/** The point clicked, in screenshot pixels; undefined for a keyboard press, which has no point. */
export function pointOf(event: MouseEvent<HTMLElement>, shot: Shot): Pin | undefined {
  const box = event.currentTarget.getBoundingClientRect();
  if (event.detail === 0 || box.width <= 0 || box.height <= 0) return undefined;
  return clampPin(
    {
      x: ((event.clientX - box.left) / box.width) * shot.width,
      y: ((event.clientY - box.top) / box.height) * shot.height,
    },
    shot,
  );
}

const place = (pin: Pin, shot: Shot) => ({
  left: `${(pin.x / shot.width) * 100}%`,
  top: `${(pin.y / shot.height) * 100}%`,
});

/** A comment's pin stands up and right of its point, so what is under the point stays readable. */
const beside = (pin: Pin, shot: Shot) => {
  const { left, top } = place(pin, shot);
  return { '--x': left, '--y': top } as CSSProperties;
};

/** What the comment box keeps clear around a point, in window pixels. */
const CLEAR = 60;

/** While a comment box is open, a layer that takes pins says so (Place pin is offered); the
    point being placed, if this layer takes pins. */
function usePlacingPoint(takes: boolean, placing: PinPlacing | undefined): Pin | undefined {
  const register = placing?.open && takes ? placing.register : undefined;
  useEffect(() => register?.(), [register]);
  return takes ? placing?.point : undefined;
}

/** Over the screenshot: a click opens the comment popover pinned there, like a line comment.
    Pins of this shot's comments carry the comment's number in the comments panel. */
export function PinLayer(props: {
  shot: Shot;
  pins: { n: number; comment: ReviewComment }[];
  draft: Pin | undefined;
  onPoint: (pin: Pin | undefined) => void;
  /** Whether a click pins a comment here; Swipe, Diff and Both skins show pins but take none. */
  place?: boolean;
  /** The comment opened from a link: its pin pulses once. */
  linked?: string | undefined;
  /** Placing the draft's pin from the keyboard; only a layer that takes pins shows the point. */
  placing?: PinPlacing | undefined;
  /** A click on a comment's pin opens that comment in the comments panel. */
  onShow?: ((id: string) => void) | undefined;
}) {
  const { shot, pins, draft, onPoint, placing } = props;
  const takes = props.place ?? true;
  const point = usePlacingPoint(takes, placing);
  const chosen = point ?? draft;
  return (
    <>
      {takes && (
        <button
          type="button"
          className="pin-layer"
          aria-label="Comment on this screenshot"
          {...tip('Comment (c): click the screenshot to pin it to a spot', { focusOnly: true })}
          onClick={(event) => onPoint(pointOf(event, shot))}
        />
      )}
      {pins.map(({ n, comment }) => (
        <button
          type="button"
          key={comment.id}
          className={`pin at-point st-${comment.status}${comment.id === props.linked ? ' is-linked' : ''}`}
          style={beside(comment.pin as Pin, shot)}
          aria-label={`Show comment ${n}`}
          onClick={() => props.onShow?.(comment.id)}
        >
          {n}
        </button>
      ))}
      {draft && !point && (
        <span className="pin at-point is-draft" style={beside(draft, shot)} aria-hidden="true">
          +
        </span>
      )}
      {chosen && <span className="pin-chosen" data-chosen="0 0" data-keep={CLEAR} style={place(chosen, shot)} />}
      {point && placing && <PinPlacer shot={shot} at={point} placing={placing} />}
    </>
  );
}
