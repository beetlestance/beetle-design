import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Pin } from './Composer.js';
import type { Shot } from './model.js';
import { PLACE_HINT, placeKey, pointSentence } from './pinPlace.js';
import type { PinPlacing } from './usePinPlacing.js';

/** The movable point of a pin placed from the keyboard: a neutral crosshair that takes focus, with
    a message above the dock naming its keys. Its own keys (arrows, Enter, Escape) are handled here and go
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
      <span id={hint} className="sr-only">
        {pointSentence(at)}. {PLACE_HINT}
      </span>
      {/* Above the dock, not beside the point: the comment box would cover it there. */}
      {createPortal(
        <div className="banner" aria-hidden="true">
          <span className="banner-text">
            <span className="banner-dot is-info" />
            Arrows move the pin, Enter places, Esc cancels
          </span>
        </div>,
        document.body,
      )}
    </>
  );
}
