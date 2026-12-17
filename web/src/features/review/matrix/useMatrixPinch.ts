import { useRef, useState } from 'react';
import { usePinch } from '../usePinch.js';
import { gestureStep, wheelStep } from './scale.js';

/** A pinch over the grid steps the thumbnail size through `step`, the path − and + take; the page
    never zooms. Returns the ref for the screen's root, where the pinch is caught. */
export function useMatrixPinch(step: (by: 1 | -1) => void, enabled: boolean): (element: HTMLElement | null) => void {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const sum = useRef(0);
  const base = useRef(1);
  const over = (target: Element) => enabled && target.closest('.mx-main') !== null;
  usePinch(root, {
    onWheel: (delta, _at, target) => {
      if (!over(target)) return;
      const next = wheelStep(sum.current, delta);
      sum.current = next.sum;
      if (next.step !== 0) step(next.step);
    },
    onGestureStart: () => {
      base.current = 1;
      sum.current = 0;
    },
    onGesture: (scale, target) => {
      if (!over(target)) return;
      const next = gestureStep(base.current, scale);
      base.current = next.base;
      if (next.step !== 0) step(next.step);
    },
  });
  return setRoot;
}
