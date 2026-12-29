import { useCallback, useEffect, useState } from 'react';
import type { Pin } from './Composer.js';
import type { Shot } from './model.js';
import { startPoint } from './pinPlace.js';

/** The keyboard placement of a draft's pin (`pinPlace.ts`). It belongs to the draft's shot, and
    only shows while a screenshot on screen takes pins (Beside or Alone): while a comment box is
    open, each such pin layer registers itself, so the box offers Place pin only then. */
export function usePinPlacing(
  composer: { shot: string; pin: Pin | undefined } | undefined,
  shot: Shot | undefined,
  setPin: (pin: Pin) => void,
  density = 1,
) {
  const [point, setPoint] = useState<{ shot: string; at: Pin }>();
  const [targets, setTargets] = useState(0);
  const closed = composer === undefined;
  useEffect(() => {
    if (closed) setPoint(undefined);
  }, [closed]);
  const canPlace = targets > 0 && shot !== undefined;
  const at = composer && canPlace && point?.shot === composer.shot ? point.at : undefined;
  const register = useCallback(() => {
    setTargets((n) => n + 1);
    return () => setTargets((n) => n - 1);
  }, []);
  return {
    /** The point being placed, in screenshot pixels. */
    point: at,
    canPlace,
    /** A comment box is open, so pin layers say whether they take pins (none re-renders otherwise). */
    open: !closed,
    register,
    start: () => {
      if (composer && shot && canPlace) setPoint({ shot: composer.shot, at: startPoint(shot, composer.pin, density) });
    },
    move: (to: Pin) => setPoint((p) => p && { ...p, at: to }),
    place: () => {
      if (at) setPin(at);
      setPoint(undefined);
    },
    cancel: () => setPoint(undefined),
  };
}

export type PinPlacing = ReturnType<typeof usePinPlacing>;
