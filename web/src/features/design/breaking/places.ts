/* Where a screen is looked at: every size the design has and 320 px, then every size again with text
   at 200 % and, when the design supports it, right to left. */
import type { Condition } from '../../../../frame/protocol.js';
import type { Design } from '../model.js';
import type { Size } from '../changed/eyes.js';
import { placeUnder } from './findings.js';

export interface Place extends Size {
  /** A viewport's id, '320', or a condition at a viewport (`placeUnder`). */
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
  const between = sorted.slice(1, -1);
  out.push(...between.map(plain));
  const all = [wide, ...(wide === narrow ? [] : [narrow]), ...between];
  const under = (condition: Condition) =>
    all.map((v): Place => ({ ...plain(v), id: placeUnder(condition, v.id), conditions: [condition] }));
  return [...out, ...under('text200'), ...(file.rtl ? under('rtl') : [])];
}
