import { tip } from '../../components/HoverLabel.js';
import type { MouseEvent } from 'react';
import type { Pin } from './Composer.js';
import type { Shot } from './model.js';
import type { ReviewComment } from './reviewState.js';

const MAX = 16_384;
const clamp = (v: number, size: number) => Math.min(MAX, Math.max(0, Math.min(size - 1, Math.round(v))));

/** The point clicked, in screenshot pixels; undefined for a keyboard press, which has no point. */
export function pointOf(event: MouseEvent<HTMLElement>, shot: Shot): Pin | undefined {
  const box = event.currentTarget.getBoundingClientRect();
  if (event.detail === 0 || box.width <= 0 || box.height <= 0) return undefined;
  return {
    x: clamp(((event.clientX - box.left) / box.width) * shot.width, shot.width),
    y: clamp(((event.clientY - box.top) / box.height) * shot.height, shot.height),
  };
}

const place = (pin: Pin, shot: Shot) => ({
  left: `${(pin.x / shot.width) * 100}%`,
  top: `${(pin.y / shot.height) * 100}%`,
});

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
}) {
  const { shot, pins, draft, onPoint } = props;
  const takes = props.place ?? true;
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
        <span
          key={comment.id}
          className={`pin st-${comment.status}${comment.id === props.linked ? ' is-linked' : ''}`}
          style={place(comment.pin as Pin, shot)}
          aria-hidden="true"
        >
          {n}
        </span>
      ))}
      {draft && (
        <span className="pin is-draft" style={place(draft, shot)} aria-hidden="true">
          +
        </span>
      )}
    </>
  );
}
