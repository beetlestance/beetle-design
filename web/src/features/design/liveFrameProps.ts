/* What a live page is given, and what it answers (LiveFrame.tsx). */
import type { Anchor, Hit, LoadPayload, Measured, Rect, Revealed } from '../../../frame/protocol.js';
import type { PartDetail, PartRef, Pointed } from '../../../frame/parts-protocol.js';
import type { MotionLink } from './motionLink.js';
import type { Replay } from './moves.js';
import type { FrameGuide } from './usePlayGuide.js';

export interface FrameResult {
  ok: boolean;
  reason: string | null;
  ms: number;
}

export interface LiveFrameProps {
  payload: Omit<LoadPayload, 'key'>;
  width: number;
  height: number;
  scale: number;
  title: string;
  /** Changes when the frame must answer anew for a page it may already show. */
  turn?: number | undefined;
  /** Out of the tab order and deaf to the pointer: a thumbnail. */
  inert?: boolean;
  /** Waited for though it is inert: a page laid over another. */
  awaited?: boolean;
  /** Drawn with nothing moving, for one too small to be read. */
  still?: boolean;
  onResult?: ((result: FrameResult) => void) | undefined;
  /** Run mode opened this data-id, or closed everything. */
  onOpened?: ((id: string | null) => void) | undefined;
  /** Run mode: a link was pressed, and `takeMove` answers, once, what the next page arrives with. */
  play?: { go: (to: string, move: string | null) => void; takeMove: () => string | undefined } | undefined;
  /** Play through a flow's steps: asks what can be pressed, for the rings. */
  guide?: FrameGuide | undefined;
  /** A move to show again: the page it came from, then this one with its motion. */
  replay?: Replay | undefined;
  /** Elements to report the places of, again after each draw, scroll and resize. */
  anchors?: Anchor[] | undefined;
  /** The part under Inspect's pointer: asked for with them, and alone when only it changes. */
  hovered?: Anchor | undefined;
  /** Scrolled to once drawn, and when it changes. */
  reveal?: Revealed | undefined;
  onRects?: ((rects: Record<string, Rect[]>) => void) | undefined;
  onElements?: ((anchors: Anchor[]) => void) | undefined;
  onPick?: ((hit: Hit | null) => void) | undefined;
  /** How every element is drawn, after each draw, at each width and when `look` changes. */
  onMeasured?: ((elements: Measured[], look: string) => void) | undefined;
  /** Names what is on view, and comes back with what was measured of it. */
  look?: string | undefined;
  /** Inspect: the part under the pointer, or pressed. */
  onPointed?: ((part: Pointed | null, press: boolean) => void) | undefined;
  onEscape?: (() => void) | undefined;
  /** The motion tools of Play and Inspect. */
  motion?: MotionLink | undefined;
  /** The parts there are, asked for again after each draw. */
  onParts?: ((parts: PartRef[]) => void) | undefined;
  /** The part to say how it is drawn, and where that is said. */
  detailed?: PartRef | undefined;
  onDetail?: ((detail: PartDetail | null) => void) | undefined;
}
