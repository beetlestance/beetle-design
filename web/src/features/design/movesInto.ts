/* The motions that lead to a screen, read from where the presses of the other screens and of the
   components they use lead: an interaction's own `move`, else the design's. */
import { modelOf, rulesIn, targetSpot, type Model, type ScreenRules } from '@beetle-design/contracts/interactions';
import { isMotionName } from '@beetle-design/contracts/links';
import { MOTION_MAX } from '../../../frame/motion-protocol.js';
import type { Design, ScreenDef } from './model.js';

const PRESS = /\s(?:data-)?press\s*=\s*["']([^"':]+)["']/g;

/** The presses a screen's markup and that of the components it places write, and those that happen
    with no control. */
function pressesOf({ html, components, interactions }: Design, screen: string): Set<string> {
  const own = html[screen] ?? '';
  const file = interactions.screens[screen];
  const used = Object.entries(components).filter(([name]) => new RegExp(`<ui-${name}[\\s/>]`).test(own));
  const found = new Set<string>();
  for (const markup of [own, ...used.map(([, source]) => source)])
    for (const [, press = ''] of markup.matchAll(PRESS)) found.add(press);
  for (const press of unpressed(file)) found.add(press);
  return found;
}

const unpressed = (file: ScreenRules | undefined): string[] =>
  [file?.on, ...Object.values(file?.states ?? {}).map((state) => state.on)].flatMap((rules) =>
    Object.entries(rules ?? {}).flatMap(([press, rule]) => (rule?.by ? [press] : [])),
  );

/** The motions by which a screen's presses, in any of its states, arrive at another. */
function motionsFrom(design: Design, model: Model, from: ScreenDef, to: string): string[] {
  const presses = [...pressesOf(design, from.id)];
  return from.states.flatMap(({ id }) => {
    const rules = rulesIn(model, { screen: from.id, state: id });
    return presses.flatMap((press) => {
      const rule = rules.get(press);
      if (!rule?.target || targetSpot(model, from.id, rule.target)?.screen !== to) return [];
      return rule.move ?? design.file.move ?? [];
    });
  });
}

/** One row for each screen and motion that arrive here; `id` says both. */
export function movesInto(design: Design, screen: string): { id: string; motion: string }[] {
  const moves = new Map<string, string>();
  const model = modelOf(design.interactions, design.screens);
  for (const from of design.screens) {
    if (from.id === screen) continue;
    for (const motion of motionsFrom(design, model, from, screen))
      if (isMotionName(motion)) moves.set(`${from.id} ${motion}`, motion);
  }
  return [...moves].slice(0, MOTION_MAX).map(([id, motion]) => ({ id, motion }));
}

/** The title of the screen a row of `movesInto` comes from. */
export const movedFrom = (design: Design, id: string) =>
  design.screens.find((s) => s.id === id.split(' ')[0])?.title ?? id;
