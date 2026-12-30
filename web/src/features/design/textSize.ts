/* The project's largest text, as Break UI and the Content menu try it. A design carries it only
   when it is not 200, so that the default draws and names everything as before. */
import type { Design } from './model.js';

export type LargestText = 100 | 130 | 150 | 200;
export type TextCondition = 'text130' | 'text150' | 'text200';

/** The condition that enlarges the text as this design's project asks; none at 100 %. */
export function textCondition({ largestText = 200 }: Design): TextCondition | undefined {
  return largestText === 100 ? undefined : `text${largestText}`;
}

const sized = new WeakMap<Design, Map<LargestText, Design>>();

/** The design as its project tries it; the same object for the same setting. */
export function sizedDesign(design: Design, largestText: LargestText = 200): Design {
  if (largestText === 200) return design;
  const mine = sized.get(design) ?? new Map<LargestText, Design>();
  sized.set(design, mine);
  const found = mine.get(largestText) ?? { ...design, largestText };
  mine.set(largestText, found);
  return found;
}

/** What a Break UI result's name ends with: nothing at 200, so results kept before stay. */
export const textSuffix = ({ largestText = 200 }: Design) => (largestText === 200 ? '' : `|text${largestText}`);
