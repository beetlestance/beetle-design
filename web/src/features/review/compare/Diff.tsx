/* Diff: After faint, with the pixels that differ from Before in one colour, drawn in the browser on a
   canvas from the two images (comparison plan, Changed regions). The images come from this
   origin, so the canvas can be read. Both are aligned at the top left; the area only one has
   is hatched and named. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cssSize, type Picture } from '../model.js';
import { Figure } from '../Figure.js';
import type { Size } from '../useViewPrefs.js';
import { diffPixels, workingScale } from './diffPixels.js';
import { unionOf, type Side } from './Swipe.js';
import { shortName } from './SwipeHandle.js';

type Drawn = { state: 'drawing' } | { state: 'drawn'; changed: number } | { state: 'failed'; why: string };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('An image could not be read.'));
    image.src = src;
  });
}

/** One image's pixels on a canvas of the pair's working size, at its top left. */
function pixelsOf(ctx: CanvasRenderingContext2D, image: HTMLImageElement, p: Picture, scale: number) {
  const { width, height } = cssSize(p);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(image, 0, 0, Math.round(width * scale), Math.round(height * scale));
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
}

/** A colour of the app's theme, `#rrggbb`. */
function inkOf(canvas: HTMLElement, token: string): [number, number, number] {
  const hex = parseInt(getComputedStyle(canvas).getPropertyValue(token).trim().slice(1), 16);
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function draw(canvas: HTMLCanvasElement, images: HTMLImageElement[], after: Picture, before: Picture): number {
  const outer = unionOf(cssSize(after), cssSize(before));
  // Both are drawn over the same CSS pixels, at the denser one's resolution.
  const dense = Math.max(after.density, before.density);
  const shrink = workingScale(outer.width * dense, outer.height * dense);
  const scale = dense * shrink;
  canvas.width = Math.max(1, Math.round(outer.width * scale));
  canvas.height = Math.max(1, Math.round(outer.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw on a canvas.');
  const a = pixelsOf(ctx, images[0] as HTMLImageElement, after, scale);
  const b = pixelsOf(ctx, images[1] as HTMLImageElement, before, scale);
  const out = ctx.createImageData(canvas.width, canvas.height);
  // Scaled drawing blends neighbours; at 1:1 any change of more than 3 of 255 counts, as on the installation.
  const blended = shrink < 1 || after.density !== before.density;
  const changed = diffPixels(a, b, out.data, blended ? 16 : 3, {
    lit: inkOf(canvas, '--color-fail'),
    paper: inkOf(canvas, '--color-panel'),
  });
  ctx.putImageData(out, 0, 0);
  return changed;
}

function useDiff(after: Picture, before: Picture) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState<Drawn>({ state: 'drawing' });
  useEffect(() => {
    let live = true;
    setDrawn({ state: 'drawing' });
    Promise.all([loadImage(after.src), loadImage(before.src)])
      .then((images) => {
        if (!live || !canvas.current) return;
        setDrawn({ state: 'drawn', changed: draw(canvas.current, images, after, before) });
      })
      .catch((error: unknown) => {
        if (live) setDrawn({ state: 'failed', why: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      live = false;
    };
    // A picture is rebuilt on every render; its source and size are what it is.
  }, [after.src, before.src, after.width, after.height, before.width, before.height, after.density, before.density]);
  return { canvas, drawn };
}

/** The rows or columns only one image has, named, below or right of the shared area. */
function OnlyOne({ after, before }: { after: Side; before: Side }) {
  const a = cssSize(after.picture);
  const b = cssSize(before.picture);
  const outer = unionOf(a, b);
  const notes: { key: string; style: object; text: string }[] = [];
  if (a.height !== b.height) {
    const longer = a.height > b.height ? after : before;
    const top = Math.min(a.height, b.height);
    notes.push({
      key: 'rows',
      style: { top: `${(top / outer.height) * 100}%`, left: 0, right: 0, bottom: 0 },
      text: `Only in ${shortName(longer.label)}: rows ${top}–${outer.height}`,
    });
  }
  if (a.width !== b.width) {
    const wider = a.width > b.width ? after : before;
    const left = Math.min(a.width, b.width);
    notes.push({
      key: 'columns',
      style: { left: `${(left / outer.width) * 100}%`, top: 0, right: 0, bottom: 0 },
      text: `Only in ${shortName(wider.label)}: columns ${left}–${outer.width}`,
    });
  }
  return notes.map((n) => (
    <span key={n.key} className="cmp-only" style={n.style}>
      <span>{n.text}</span>
    </span>
  ));
}

export function Diff(props: { after: Side; before: Side; size: Size; caption?: ReactNode }) {
  const { after, before, size, caption } = props;
  const { canvas, drawn } = useDiff(after.picture, before.picture);
  const outer = unionOf(cssSize(after.picture), cssSize(before.picture));
  const name = `${after.label} faint, with the pixels that differ from ${before.label} in red`;
  return (
    <Figure box={outer} common={caption ? outer : undefined} caption={caption}>
      <div className={`shot-box size-${size} cmp-box cmp-diff`}>
        <div className="cmp-canvas-box" role="img" aria-label={name}>
          <canvas ref={canvas} className="cmp-canvas" />
        </div>
        <OnlyOne after={after} before={before} />
        {drawn.state === 'drawing' && (
          <p className="cmp-diff-note" role="status">
            Drawing the difference
          </p>
        )}
        {drawn.state === 'failed' && (
          <p className="cmp-diff-note" role="alert">
            The difference could not be drawn: {drawn.why}
          </p>
        )}
        {drawn.state === 'drawn' && drawn.changed === 0 && (
          <p className="cmp-diff-note" role="status">
            No pixel differs at this size
          </p>
        )}
      </div>
    </Figure>
  );
}
