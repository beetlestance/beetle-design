import type { ReviewModel, Shot } from './model.js';

const rank = (list: { id: string }[], id: string) => {
  const i = list.findIndex((x) => x.id === id);
  return i < 0 ? list.length : i;
};

/** The case's shots in a stable order: variant, then skin and viewport as the manifest lists them. */
export function orderedShots(model: ReviewModel, caseId: string): Shot[] {
  return [...model.shotsOf(caseId)].sort(
    (a, b) =>
      a.variant.localeCompare(b.variant) ||
      rank(model.skins, a.skin) - rank(model.skins, b.skin) ||
      rank(model.viewports, a.viewport) - rank(model.viewports, b.viewport),
  );
}

/** The shot named in the link if it belongs to the case, otherwise the case's first shot. */
export function currentShot(model: ReviewModel, caseId: string, shotId: string | null): Shot | undefined {
  const shots = orderedShots(model, caseId);
  return shots.find((s) => s.id === shotId) ?? shots[0];
}

/** The shot with the same variant at another skin or viewport, if it was captured. */
export function shotAt(model: ReviewModel, from: Shot, skin: string, viewport: string): Shot | undefined {
  return model.shotsOf(from.case).find((s) => s.variant === from.variant && s.skin === skin && s.viewport === viewport);
}

/** The first shot of another variant, keeping skin and viewport when that shot exists. */
export function shotOfVariant(model: ReviewModel, from: Shot, variant: string): Shot | undefined {
  const shots = orderedShots(model, from.case).filter((s) => s.variant === variant);
  return shots.find((s) => s.skin === from.skin && s.viewport === from.viewport) ?? shots[0];
}

export function variantsOf(model: ReviewModel, caseId: string): string[] {
  return [...new Set(orderedShots(model, caseId).map((s) => s.variant))];
}

/** The next captured skin (`s`) or viewport (`v`) of the same variant, wrapping round. */
export function cycleShot(model: ReviewModel, from: Shot, axis: 'skin' | 'viewport'): Shot | undefined {
  const list = orderedShots(model, from.case).filter(
    (s) => s.variant === from.variant && (axis === 'skin' ? s.viewport === from.viewport : s.skin === from.skin),
  );
  return list[(list.indexOf(from) + 1) % list.length];
}

/** The same shot in the other skin, for the "both skins" comparison. */
export function otherSkin(model: ReviewModel, from: Shot): Shot | undefined {
  return model.skins
    .filter((skin) => skin.id !== from.skin)
    .map((skin) => shotAt(model, from, skin.id, from.viewport))
    .find((s) => s !== undefined);
}

export const labelOf = (list: { id: string; label: string }[], id: string) =>
  list.find((x) => x.id === id)?.label ?? id;
