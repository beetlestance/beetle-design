/* What the Motion list says of the picked interaction while nothing moves: its move as the rules
   and tokens give it, before it is made and when it moved nothing on the page. Pure. */
import { isMotionName } from '@beetle-design/contracts/links';
import { tokenValue } from '@beetle-design/contracts/tokens-css';
import type { Design } from './model.js';
import { placeSaid } from './moves.js';
import type { MotionRow } from './motionRows.js';
import type { Ahead } from './useInteractionPlay.js';

export interface AheadSaid {
  row?: MotionRow;
  note?: string;
}

/** As frame/transition.ts draws it where the design has no such token. */
const UNSAID_MS = 240;

/** The move's time in this skin, with the token that gives it. */
function durationOf({ tokens }: Design, skin: string) {
  const value = tokenValue({ ...tokens.all, ...tokens.skins[skin] } as Parameters<typeof tokenValue>[0], 'motion.move');
  const found = /^\s*([\d.]+)(m?s)\s*$/.exec(value ?? '');
  const ms = found ? Number(found[1]) * (found[2] === 's' ? 1000 : 1) : UNSAID_MS;
  return { raw: `${Math.round(ms)} ms`, token: found ? 'motion-move' : null };
}

export function aheadSaid(design: Design, skin: string, { from, to, motion, made }: Ahead): AheadSaid {
  if (motion === undefined || !isMotionName(motion)) return { note: 'This interaction has no motion.' };
  const fromSaid = placeSaid(design, from);
  const toSaid = to ? placeSaid(design, to) : 'the screen before';
  const duration = durationOf(design, skin);
  const row = {
    id: null,
    name: 'Whole move',
    what: `${fromSaid} to ${toSaid} · ${duration.raw}`,
    lines: [
      { label: 'From', raw: fromSaid },
      { label: 'To', raw: toSaid },
      { label: 'Duration', ...duration },
    ],
    total: 0,
  };
  return made ? { row, note: 'Nothing moves on the page.' } : { row };
}
