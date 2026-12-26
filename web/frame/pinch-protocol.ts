/** A pinch over the page, which the frame cancelled: the viewer zooms its board instead. `x` and
    `y` are the pointer in the frame's own pixels. A `wheel` is a Ctrl/⌘ wheel event; a `gesture` is
    Safari's, `scale` being relative to its start. */
export type Pinched =
  | { bd: 1; type: 'wheel'; delta: number; mode: number; x: number; y: number }
  | { bd: 1; type: 'gesture'; start: boolean; scale: number; x: number; y: number };
