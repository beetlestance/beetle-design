/* For a part Inspect has chosen that a component draws: that component's uses on the screen, to be
   outlined, and what the chosen one is called. */
import { anchorKey, type Anchor, type Rect } from '../../../frame/protocol.js';
import type { PartRef } from '../../../frame/parts-protocol.js';
import { type ComponentUses } from './componentUses.js';
import { useComponentIndex } from './useComponentIndex.js';
import { usedSaid } from './componentRows.js';
import { componentAt } from './inspectContent.js';
import { titleOf, type Design, type Look } from './model.js';

export interface OtherUses {
  /** To ask the frame for, the chosen use among them. */
  anchors: Anchor[];
  /** The one the chosen part is in. */
  own: string;
  /** "Button · used on 3 screens". */
  said: string;
}

/** The address of the use a part is in. */
const aroundOf = (address: string) => address.slice(0, Math.max(0, address.lastIndexOf('/')));

export function useOtherUses(
  design: Design,
  { screen: { id: screen }, profile }: Look,
  chosen: PartRef | undefined,
): OtherUses | undefined {
  const at = chosen && componentAt(design, chosen);
  const index = useComponentIndex(design, profile, at !== undefined);
  const screens = at && index?.get(at.name)?.screens;
  if (!chosen || !at || !screens) return undefined;
  return usesOf(screen, { ...at, part: chosen.id }, screens);
}

function usesOf(
  screen: string,
  { name, use, part }: { name: string; use: string | null; part: string },
  screens: ComponentUses['screens'],
): OtherUses {
  const file = `screens/${screen}.html`;
  const addresses = [...(screens.find((s) => s.screen === screen)?.addresses ?? [])];
  return {
    anchors: addresses.map((id) => ({ file, id })),
    own: anchorKey({ file, id: use ?? aroundOf(part) }),
    said: `${titleOf(name)} · used on ${usedSaid(screens.length)}`,
  };
}

/** Every place of the other uses: of a list's rows, all but the chosen one. */
export const otherRects = (uses: OtherUses, rects: Record<string, Rect[]>, copy: number): Rect[] =>
  uses.anchors.flatMap((a) => {
    const key = anchorKey(a);
    return (rects[key] ?? []).filter((_, i) => key !== uses.own || i !== copy);
  });
