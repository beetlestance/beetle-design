/* What Play adds to the messages (protocol.ts): a press on a link, told to the page around the frame,
   which decides where it goes; a press that did nothing; what on the page can be pressed, for the
   rings a flow with steps draws; a key pressed in a page that runs, which is the viewer's to act on;
   and how the next page arrives. */
import { isRecord, isRect, matches, type Shape } from './shapes.js';

/** One thing on the page that can be pressed: where it goes (`data-go`, as written) or what it opens
    (the name states.json lists), and where it is drawn. */
export interface Press {
  to: string | null;
  opens: string | null;
  rect: { x: number; y: number; w: number; h: number };
  /** Scrolled out of view. */
  off: boolean;
}

export const PRESSES_MAX = 200;

/** Asked of the live frame: what can be pressed, or to scroll the one at `index` of them into view. */
export type PlayToFrame =
  { bd: 1; type: 'presses'; key: number } | { bd: 1; type: 'bring'; key: number; index: number };

export type PlayFromFrame =
  | { bd: 1; type: 'went'; key: number; to: string; move: string | null }
  | { bd: 1; type: 'nowhere'; key: number }
  | { bd: 1; type: 'presses'; key: number; presses: Press[] }
  /** `press` is the character typed, one of `VIEWER_KEYS`. */
  | { bd: 1; type: 'pressed'; key: number; press: string };

/** The only presses a page passes on: what a single-key shortcut can be. Tab, Enter, Space and the
    arrows have longer names and stay the page's. */
export const VIEWER_KEYS = /^[a-z0-9?/+=-]$/;

const SHORT = 100;
const isShort = (v: unknown) => typeof v === 'string' && v.length <= SHORT;

const isName = (v: unknown) => v === null || isShort(v);
const PRESS: Shape = { to: isName, opens: isName, rect: isRect, off: (v) => typeof v === 'boolean' };
const isPresses = (v: unknown) =>
  Array.isArray(v) && v.length <= PRESSES_MAX && v.every((p) => isRecord(p) && matches(p, PRESS));

const ASKED: Record<PlayToFrame['type'], Shape> = {
  presses: { key: Number.isInteger },
  bring: { key: Number.isInteger, index: Number.isInteger },
};

export function parsePlayAsked(data: unknown): PlayToFrame | undefined {
  if (!isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(ASKED, data.type)) return undefined;
  return matches(data, ASKED[data.type as PlayToFrame['type']]) ? (data as PlayToFrame) : undefined;
}

export const PLAY_ANSWERS: Record<PlayFromFrame['type'], Record<string, (v: unknown) => boolean>> = {
  went: { key: Number.isInteger, to: isShort, move: isName },
  nowhere: { key: Number.isInteger },
  presses: { key: Number.isInteger, presses: isPresses },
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
