/* The motions that lead to a screen, read from the links in the other screens and in the components
   they use: a link's own `data-move`, else the design's. */
import { isMotionName, targetOf } from '@beetle-design/contracts/links';
import { MOTION_MAX } from '../../../frame/motion-protocol.js';
import type { Design } from './model.js';

const TAG = /<[a-z][^>]*\sdata-go\s*=[^>]*>/gi;
const attr = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag)?.[1];

/** A screen's markup and that of the components it names. */
function markupOf({ html, components }: Design, screen: string): string {
  const own = html[screen] ?? '';
  const used = Object.entries(components).filter(([name]) => new RegExp(`name=["']${name}["']`).test(own));
  return [own, ...used.map(([, markup]) => markup)].join('\n');
}

/** One row for each screen and motion that arrive here; `id` says both. */
export function movesInto(design: Design, screen: string): { id: string; motion: string }[] {
  const moves = new Map<string, string>();
  for (const from of design.screens) {
    if (from.id === screen) continue;
    for (const [tag] of markupOf(design, from.id).matchAll(TAG)) {
      const motion = attr(tag, 'data-move') ?? design.file.move;
      if (targetOf(attr(tag, 'data-go') ?? '')?.screen !== screen || !motion || !isMotionName(motion)) continue;
      moves.set(`${from.id} ${motion}`, motion);
    }
  }
  return [...moves].slice(0, MOTION_MAX).map(([id, motion]) => ({ id, motion }));
}

/** The title of the screen a row of `movesInto` comes from. */
export const movedFrom = (design: Design, id: string) =>
  design.screens.find((s) => s.id === id.split(' ')[0])?.title ?? id;
