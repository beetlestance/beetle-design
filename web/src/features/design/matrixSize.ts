/* How the Matrix's cells are sized. At Fit the columns share the width in proportion to their
   viewports' shapes and every cell is as tall as the stylesheet says; a zoom gives each cell its
   viewport's own shape at that height. */
import type { Design } from './model.js';

export type Viewport = Design['file']['viewports'][number];

/** Widest first: Desktop, Tablet, Phone. */
export const byWidth = (viewports: readonly Viewport[]) => [...viewports].sort((a, b) => b.width - a.width);

/** The grid's columns for one skin at Fit. */
export const columnsAt = (viewports: readonly Viewport[]) =>
  viewports.map((v) => `minmax(0, ${(v.width / v.height).toFixed(3)}fr)`).join(' ');
