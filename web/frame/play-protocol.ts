/* What Play adds to the messages (protocol.ts): a press on a link, told to the page around the frame,
   which decides where it goes. */

export type PlayFromFrame = { bd: 1; type: 'went'; key: number; to: string; move: string | null };

const SHORT = 100;
const isShort = (v: unknown) => typeof v === 'string' && v.length <= SHORT;

export const PLAY_ANSWERS: Record<PlayFromFrame['type'], Record<string, (v: unknown) => boolean>> = {
  went: { key: Number.isInteger, to: isShort, move: (v) => v === null || isShort(v) },
};
