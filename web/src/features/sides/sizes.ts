/* The sizes a view offers. In a project with both sides they are those of both, so that switching
   moves nothing: one the side on screen lacks stays in its place, off, with why. */
import { bySize } from '../../components/ViewDock.js';
import { useSides, type Sides } from './context.js';

export interface Size {
  id: string;
  label: string;
  width: number;
  /** Why it cannot be chosen on this side. */
  why?: string | undefined;
}

export const NO_SHOTS = 'No screenshots at this size';
const NO_DESIGN = 'No design at this size';

/** The other side's sizes that this side has none like. */
function lacking({ both, side, design, model, pairing }: Sides): Size[] {
  if (!both || !pairing || !design || !model) return [];
  const onDesign = side === 'design';
  const other = onDesign ? model.viewports : design.file.viewports;
  const paired = onDesign ? pairing.viewports.toDesign : pairing.viewports.toImplementation;
  return other
    .filter((v) => paired(v.id) === undefined)
    .map(({ id, label, width }) => ({ id: `other:${id}`, label, width, why: onDesign ? NO_DESIGN : NO_SHOTS }));
}

/** Desktop first. */
export function useSizes(own: readonly Size[]): Size[] {
  return bySize([...own, ...lacking(useSides())]);
}
