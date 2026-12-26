/* How the Matrix's cells are sized. At Fit the columns share the width in proportion to their
   viewports' shapes and every cell is as tall as the stylesheet says; a zoom gives each cell its
   viewport's own shape at that height. */
import { useEffect, useState } from 'react';
import type { Frame } from '../review/useViewPrefs.js';
import type { Design } from './model.js';

export type Viewport = Design['file']['viewports'][number];

/** Widest first: Desktop, Tablet, Phone. */
export const byWidth = (viewports: readonly Viewport[]) => [...viewports].sort((a, b) => b.width - a.width);

/** The grid's columns for one skin at Fit. */
export const columnsAt = (viewports: readonly Viewport[]) =>
  viewports.map((v) => `minmax(0, ${(v.width / v.height).toFixed(3)}fr)`).join(' ');

const told = new Map<Element, (box: { width: number; height: number }) => void>();
let watch: ResizeObserver | undefined;

/** One observer for every cell. */
function sizes(): ResizeObserver {
  watch ??= new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) told.get(target)?.(contentRect);
  });
  return watch;
}

/** A cell's size once it is on the page. */
export function useCellBox(fitted: boolean) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!element || !fitted) return undefined;
    told.set(element, setBox);
    sizes().observe(element);
    return () => {
      told.delete(element);
      sizes().unobserve(element);
    };
  }, [element, fitted]);
  return { ref: setElement, box };
}

/** Where a page of `viewport` goes in a cell: Crop fills it from the top, Whole shows all of it. */
export function placeIn(box: { width: number; height: number }, viewport: Viewport, frame: Frame) {
  const fit = frame === 'crop' ? Math.max : Math.min;
  const scale = fit(box.width / viewport.width, box.height / viewport.height);
  return { scale, left: (box.width - viewport.width * scale) / 2 };
}
