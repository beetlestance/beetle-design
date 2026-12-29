/* Swipe: one image with a handle; the left image shows left of it, the right image right of
   it, both aligned at the top left (comparison plan, step 4). Where one image is smaller, the area
   only the other has is hatched rather than filled with the other image. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { cssSize, type Picture } from '../model.js';
import { ShotImage } from '../ShotImage.js';
import { Figure } from '../Figure.js';
import type { Size } from '../useViewPrefs.js';
import { SwipeHandle, useSwipeHandle } from './SwipeHandle.js';

export interface Side {
  picture: Picture;
  /** The side's name with its revision, "Before · a1b2c3d", for the handle's accessible name;
      the knob shows only the part before the dot ("Before"), as the path names the revision. */
  label: string;
  alt: string;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A layer the size of `p` inside a box the size of `outer`, at its top left. */
export const layerStyle = (p: { width: number; height: number }, outer: { width: number; height: number }) =>
  ({
    '--w': p.width,
    '--h': p.height,
    width: `${(p.width / outer.width) * 100}%`,
    height: `${(p.height / outer.height) * 100}%`,
  }) as CSSProperties;

export const unionOf = (a: { width: number; height: number }, b: { width: number; height: number }) => ({
  width: Math.max(a.width, b.width),
  height: Math.max(a.height, b.height),
});

/** The region a link or a region's number asked for: in view, and drawn stronger. */
function FocusMark({ focus, outer }: { focus: Box; outer: { width: number; height: number } }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { x, y } = focus;
  useEffect(() => ref.current?.scrollIntoView?.({ block: 'center', inline: 'center' }), [x, y]);
  const style = {
    left: `${(focus.x / outer.width) * 100}%`,
    top: `${(focus.y / outer.height) * 100}%`,
    width: `${(focus.width / outer.width) * 100}%`,
    height: `${(focus.height / outer.height) * 100}%`,
  };
  return <span ref={ref} className="cmp-focus" style={style} aria-hidden="true" />;
}

interface SwipeProps {
  left: Side;
  right: Side;
  size: Size;
  /** Drawn over the right image in its own proportions: region outlines, pins. */
  overlay?: ReactNode;
  /** A region of the right image to open on: the handle starts at its middle. */
  focus?: Box | undefined;
  /** What the comparison found, in the caption. */
  note?: ReactNode;
}

export function Swipe({ left, right, size, overlay, focus, note }: SwipeProps) {
  const [a, b] = [cssSize(left.picture), cssSize(right.picture)];
  const outer = unionOf(a, b);
  // A region is in the right image's pixels.
  const d = right.picture.density;
  const shown = focus && { x: focus.x / d, y: focus.y / d, width: focus.width / d, height: focus.height / d };
  const handle = useSwipeHandle(shown ? ((shown.x + shown.width / 2) / outer.width) * 100 : 50);
  return (
    // The dock names the mode, and the handle's knob which side is which.
    <Figure box={outer} note={note}>
      {/* The pointer drags the handle anywhere on the image; the keyboard uses the handle itself. */}
      <div className={`shot-box size-${size} cmp-box cmp-swipe`} {...handle.pointer}>
        <div className="cmp-layer" style={layerStyle(b, outer)}>
          <ShotImage key={right.picture.src} picture={right.picture} alt={right.alt} size={size}>
            {overlay}
          </ShotImage>
        </div>
        <div className="cmp-clip" style={{ clipPath: `inset(0 ${100 - handle.at}% 0 0)` }}>
          <div className="cmp-layer" style={layerStyle(a, outer)}>
            <ShotImage key={left.picture.src} picture={left.picture} alt={left.alt} size={size} />
          </div>
        </div>
        {shown && <FocusMark focus={shown} outer={outer} />}
        <SwipeHandle handle={handle} left={left.label} right={right.label} />
      </div>
    </Figure>
  );
}
