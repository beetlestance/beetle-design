import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { StatusDot } from '../../components/StatusDot.js';
import type { Pin } from './Composer.js';
import type { Shot } from './model.js';
import { PLACE_HINT, placeKey, pointSentence } from './pinPlace.js';
import type { PinPlacing } from './usePinPlacing.js';

/** Which side of the point the hint goes, so it stays on the image near its edges. */
const hintSide = (pin: Pin, shot: Shot) =>
  `${pin.x > shot.width * 0.6 ? 'is-left' : ''} ${pin.y > shot.height * 0.75 ? 'is-above' : ''}`;

/** The movable point of a pin placed from the keyboard: a neutral crosshair that takes focus, with
    a hint naming its place and keys. Its own keys (arrows, Enter, Escape) are handled here and go
    no further, so they never reach Review's shortcuts; every other key does. The coordinates are
    said politely by Review's status line as the point moves. */
export function PinPlacer({ shot, at, placing }: { shot: Shot; at: Pin; placing: PinPlacing }) {
  const ref = useRef<HTMLSpanElement>(null);
  const hint = useId();
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // Nearest, not centred, and never smooth: no motion beyond the move asked for.
    ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [at.x, at.y]);
  const onKey = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const action = placeKey(at, event.key, event.shiftKey, shot);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if ('move' in action) placing.move(action.move);
    else if ('place' in action) placing.place();
    else placing.cancel();
  };
  const style = { left: `${(at.x / shot.width) * 100}%`, top: `${(at.y / shot.height) * 100}%` };
  return (
    <>
      {/* An application: a screen reader passes the arrow keys to it, which a button would not get. */}
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- role application takes its own keys */}
      <span
        ref={ref}
        className="pin-cross"
        role="application"
        aria-roledescription="pin point"
        aria-label="Pin point"
        aria-describedby={hint}
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- focusable, as an application must be
        tabIndex={0}
        style={style}
        onKeyDown={onKey}
      />
      <div id={hint} className={`pin-hint ${hintSide(at, shot)}`} style={style}>
        <b>
          <StatusDot tone="info" />
          {pointSentence(at)}
        </b>
        <span>{PLACE_HINT}</span>
      </div>
    </>
  );
}
