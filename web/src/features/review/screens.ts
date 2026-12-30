/* The screens of the revision and their states, as the side panel lists them and Previous and Next
   step through them: the design's where there is one, else the screen each case's id names. */
import { useMemo } from 'react';
import { useSides, type Sides } from '../sides/context.js';
import { implementationQuery } from '../sides/links.js';
import { groupCases, type Group, type Unit } from '../sides/pairing.js';
import type { Case, ReviewModel, Shot } from './model.js';
import type { Selection } from './useSelection.js';

export function useScreenGroups(model: ReviewModel): Group[] {
  const { pairing } = useSides();
  const own = useMemo(() => groupCases(model.cases), [model]);
  return pairing?.groups ?? own;
}

export const unitsOf = (groups: readonly Group[]): Unit[] => groups.flatMap((g) => g.units);

/** The cases in the side panel's order. */
export const casesOf = (groups: readonly Group[]): Case[] => unitsOf(groups).flatMap((u) => u.item ?? []);

/** The skin and viewport on view, in the design's ids. */
const lookOf = ({ pairing }: Sides, shot: Shot | undefined, wanted: string | undefined) => {
  const [skin, viewport] = wanted?.split(',') ?? [];
  return {
    skin: shot ? pairing?.skins.toDesign(shot.skin) : skin,
    viewport: shot ? pairing?.viewports.toDesign(shot.viewport) : viewport,
  };
};

/** The case's screenshot at the skin and viewport looked at, where it has one. */
export const sameLook = (model: ReviewModel, item: Case, now: Shot | undefined) =>
  now && model.shotsOf(item.id).find((s) => s.skin === now.skin && s.viewport === now.viewport);

/** Opens a state, keeping the skin and viewport looked at where it has them. */
export function useOpenUnit(model: ReviewModel, sel: Selection) {
  const sides = useSides();
  return ({ key, item }: Unit) => {
    if (sides.both) {
      sel.show(implementationQuery(sides, { key, ...lookOf(sides, sel.shot, sel.uncaptured) }));
      return;
    }
    if (!item) return;
    sel.show({ case: item.id, shot: sameLook(model, item, sel.shot)?.id });
  };
}
