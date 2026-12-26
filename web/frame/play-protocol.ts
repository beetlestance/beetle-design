/* What Play adds to the messages (protocol.ts): a press on a link, told to the page around the frame,
   which decides where it goes; a key pressed in a page that runs, which is the viewer's to act on; and
   how the next page arrives. */

export type PlayFromFrame =
  | { bd: 1; type: 'went'; key: number; to: string; move: string | null }
  /** `press` is the character typed, one of `VIEWER_KEYS`. */
  | { bd: 1; type: 'pressed'; key: number; press: string };

/** The only presses a page passes on: what a single-key shortcut can be. Tab, Enter, Space and the
    arrows have longer names and stay the page's. */
export const VIEWER_KEYS = /^[a-z0-9?/+=-]$/;

const SHORT = 100;
const isShort = (v: unknown) => typeof v === 'string' && v.length <= SHORT;

export const PLAY_ANSWERS: Record<PlayFromFrame['type'], Record<string, (v: unknown) => boolean>> = {
  went: { key: Number.isInteger, to: isShort, move: (v) => v === null || isShort(v) },
  pressed: { key: Number.isInteger, press: (v) => typeof v === 'string' && VIEWER_KEYS.test(v) },
};

export interface Arriving {
  /** The motion this page arrives with, where it is another than the one shown. */
  move?: string;
  /** With `move`: how many times as long it takes, when Play is slowed. */
  pace?: number;
}

export const ARRIVING: Record<keyof Arriving, (v: unknown) => boolean> = {
  move: (v) => v === undefined || typeof v === 'string',
  pace: (v) => v === undefined || v === 1 || v === 2 || v === 4,
};
