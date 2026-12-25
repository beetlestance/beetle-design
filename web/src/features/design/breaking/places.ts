/* Where a screen is looked at: the design's narrowest and widest size, 320 px and one size between
   them, then the widest with text at 200 % and, when the design supports it, right to left. */
import type { Condition } from '../../../../frame/protocol.js';
import type { Design } from '../model.js';
import type { Size } from './bench.js';

export interface Place extends Size {
  /** A viewport's id, or a condition. */
  id: string;
  conditions: Condition[];
}

export function placesOf({ file }: Design): Place[] {
  const sorted = [...file.viewports].sort((a, b) => a.width - b.width);
  const narrow = sorted[0] as (typeof sorted)[number];
  const wide = sorted.at(-1) as (typeof sorted)[number];
  const plain = (v: typeof narrow): Place => ({ id: v.id, width: v.width, height: v.height, conditions: [] });
  const out = [plain(narrow), ...(wide === narrow ? [] : [plain(wide)])];
  if (narrow.width > 320)
    out.push({ id: '320', width: 320, height: Math.round((320 * narrow.height) / narrow.width), conditions: [] });
  // Last of the sizes, so that what shows elsewhere too is traced there.
  if (sorted.length > 2) out.push(plain(sorted[Math.floor(sorted.length / 2)] as typeof narrow));
  const under = (id: Condition): Place => ({ ...plain(wide), id, conditions: [id] });
  return [...out, under('text200'), ...(file.rtl ? [under('rtl')] : [])];
}
