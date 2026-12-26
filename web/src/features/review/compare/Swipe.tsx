/* Swipe: one image with a handle; the left image shows left of it, the right image right of
   it, both aligned at the top left (comparison plan, step 4). The handle is an ARIA slider:
   ← and → move it 5 %, Home and End go to the edges. Where one image is smaller, the area only
   the other has is hatched rather than filled with the other image. */
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { Picture } from '../model.js';
import { ShotImage } from '../ShotImage.js';
import { Figure } from '../Figure.js';
import type { Size } from '../useViewPrefs.js';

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

/** "Before" of "Before · a1b2c3d": what the knob and the hatched area say. */
export const shortName = (side: Side) => side.label.split(' · ')[0] ?? side.label;

const STEP = 5;
const KEYS: Record<string, (at: number) => number> = {
  ArrowLeft: (at) => at - STEP,
  ArrowRight: (at) => at + STEP,
  ArrowDown: (at) => at - STEP,
  ArrowUp: (at) => at + STEP,
  Home: () => 0,
  End: () => 100,
};
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

function useHandle(start: number) {
  const [at, setAt] = useState(start);
  const dragging = useRef(false);
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) setAt(clamp(((event.clientX - box.left) / box.width) * 100));
  };
  return {
    at,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const move = KEYS[event.key];
      if (!move) return;
      // Handled here: the page's ← and → (previous and next case) leave a handled key alone.
      event.preventDefault();
      setAt((now) => clamp(move(now)));
    },
    pointer: {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        if ((event.target as Element).closest('button')) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        fromPointer(event);
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => dragging.current && fromPointer(event),
      onPointerUp: () => (dragging.current = false),
    },
  };
}

/** The region a link or a region's number asked for: in view, and drawn stronger. */
function FocusMark({ focus, outer }: { focus: Box; outer: { width: number; height: number } }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => ref.current?.scrollIntoView?.({ block: 'center', inline: 'center' }), [focus]);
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
  const outer = unionOf(left.picture, right.picture);
  const handle = useHandle(focus ? ((focus.x + focus.width / 2) / outer.width) * 100 : 50);
  const name = `Swipe between ${left.label} and ${right.label}`;
  return (
    // The dock names the mode, and the handle's knob which side is which.
    <Figure box={outer} note={note}>
      {/* The pointer drags the handle anywhere on the image; the keyboard uses the handle itself. */}
      <div className={`shot-box size-${size} cmp-box cmp-swipe`} {...handle.pointer}>
        <div className="cmp-layer" style={layerStyle(right.picture, outer)}>
          <ShotImage key={right.picture.src} picture={right.picture} alt={right.alt} size={size}>
            {overlay}
          </ShotImage>
        </div>
        <div className="cmp-clip" style={{ clipPath: `inset(0 ${100 - handle.at}% 0 0)` }}>
          <div className="cmp-layer" style={layerStyle(left.picture, outer)}>
            <ShotImage key={left.picture.src} picture={left.picture} alt={left.alt} size={size} />
          </div>
        </div>
        {focus && <FocusMark focus={focus} outer={outer} />}
        <div
          className="cmp-handle"
          role="slider"
          tabIndex={0}
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={handle.at}
          aria-valuetext={`${handle.at}%: ${left.label} to the left, ${right.label} to the right`}
          style={{ left: `${handle.at}%` }}
          onKeyDown={handle.onKeyDown}
        >
          <span className="cmp-knob" aria-hidden="true">
            <span>◂ {shortName(left)}</span>
            <span>{shortName(right)} ▸</span>
          </span>
        </div>
      </div>
    </Figure>
  );
}
