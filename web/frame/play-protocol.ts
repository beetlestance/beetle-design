/* What Play adds to the messages (protocol.ts): a press on a link, told to the page around the frame,
   which decides where it goes. */

/** A pinch over the page, which the frame cancelled: the viewer zooms its board instead. `x` and
    `y` are the pointer in the frame's own pixels. A `wheel` is a Ctrl/⌘ wheel event; a `gesture` is
    Safari's, `scale` being relative to its start. */
export type Pinched =
  | { bd: 1; type: 'wheel'; delta: number; mode: number; x: number; y: number }
  | { bd: 1; type: 'gesture'; start: boolean; scale: number; x: number; y: number };

export type PlayFromFrame = { bd: 1; type: 'went'; key: number; to: string; move: string | null };

const SHORT = 100;
const isShort = (v: unknown) => typeof v === 'string' && v.length <= SHORT;

export const PLAY_ANSWERS: Record<PlayFromFrame['type'], Record<string, (v: unknown) => boolean>> = {
  went: { key: Number.isInteger, to: isShort, move: (v) => v === null || isShort(v) },
};
