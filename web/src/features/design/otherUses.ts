/* For a part Inspect has chosen that a component draws: that component's uses on the screen, to be
   outlined, and what the chosen one is called. */
import { anchorKey, type Anchor, type Rect } from '../../../frame/protocol.js';
import type { PartRef } from '../../../frame/parts-protocol.js';
import { useComponentIndex } from './componentUses.js';
import { usedSaid } from './componentSection.js';
import { componentOf } from './inspectContent.js';
import { titleOf, type Design, type Look } from './model.js';

export interface OtherUses {
  /** To ask the frame for, the chosen use among them. */
  anchors: Anchor[];
  /** The one the chosen part is in. */
  own: string;
  /** "Button · used on 3 screens". */
  said: string;
}

export function useOtherUses(
  design: Design,
  { screen: { id: screen }, profile }: Look,
  chosen: PartRef | undefined,
): OtherUses | undefined {
  const component = chosen && componentOf(design, chosen);
  const index = useComponentIndex(design, profile, component !== undefined);
  const screens = component ? index?.get(component)?.screens : undefined;
  if (!chosen || !component || !screens) return undefined;
  const file = `screens/${screen}.html`;
  const addresses = [...(screens.find((s) => s.screen === screen)?.addresses ?? [])];
  return {
    anchors: addresses.map((id) => ({ file, id })),
    own: anchorKey({ file, id: chosen.id.slice(0, Math.max(0, chosen.id.lastIndexOf('/'))) }),
    said: `${titleOf(component)} · used on ${usedSaid(screens.length)}`,
  };
}

/** Every place of the other uses: of a list's rows, all but the chosen one. */
export const otherRects = (uses: OtherUses, rects: Record<string, Rect[]>, copy: number): Rect[] =>
  uses.anchors.flatMap((a) => {
    const key = anchorKey(a);
    return (rects[key] ?? []).filter((_, i) => key !== uses.own || i !== copy);
  });
