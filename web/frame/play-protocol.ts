/* What Play adds to the messages (protocol.ts): a press on a link, told to the page around the frame,
   which decides where it goes; and how the next page arrives. */

export type PlayFromFrame = { bd: 1; type: 'went'; key: number; to: string; move: string | null };

const SHORT = 100;
const isShort = (v: unknown) => typeof v === 'string' && v.length <= SHORT;

export const PLAY_ANSWERS: Record<PlayFromFrame['type'], Record<string, (v: unknown) => boolean>> = {
  went: { key: Number.isInteger, to: isShort, move: (v) => v === null || isShort(v) },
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
