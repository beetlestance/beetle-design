/* What Checks says of a design's components: one nothing uses, and markup that copies one by hand; and
   of how its files are written (structure/problems.ts). Read from the files. Warnings all: none stops
   an approval. */
import type { Anchor } from '../../../frame/protocol.js';
import { counted, type Problem } from '../checks/problems.js';
import type { Copy } from './componentCopies.js';
import { COMPONENTS_ROW } from './componentFiles.js';
import { isPiece, type ComponentIndex } from './componentUses.js';
import { titleOf, type Design, type ScreenDef } from './model.js';
import { onPart, partName } from './partName.js';
import { readStructure, type StructureProblem } from './structure/problems.js';

export type ComponentProblem =
  | (Problem & ({ source: 'unused'; component: string } | { source: 'copy'; at: ScreenDef; anchor: Anchor }))
  | StructureProblem;

function unused(component: string): ComponentProblem {
  const title = titleOf(component);
  return {
    source: 'unused',
    component,
    key: `${COMPONENTS_ROW}|${component}`,
    screen: COMPONENTS_ROW,
    severity: 'warning',
    kind: 'Components',
    title: `Nothing uses the ${title} component`,
    where: `Components · ${title} · on no screen`,
    places: [],
  };
}

function problemsOf(design: Design, index: ComponentIndex, copied: Copy[]): ComponentProblem[] {
  const idle = [...index]
    .filter(([name, uses]) => design.screens.length > 0 && uses.screens.length === 0 && !isPiece(design, name))
    .map(([name]) => unused(name));
  const copies = copied.flatMap(({ component, screen, id, ids }): ComponentProblem[] => {
    const at = design.screens.find((s) => s.id === screen);
    if (!at) return [];
    const anchor = { file: `screens/${screen}.html`, id };
    const on = onPart(partName(design, anchor, at.profiles[0], screen), id).replace(/^On/, 'on');
    const where = [at.title, on, ...(ids.length > 1 ? [`${counted(ids.length, 'copy', 'copies')}`] : [])];
    return [
      {
        source: 'copy',
        at,
        anchor,
        key: `${screen}|copy:${component}`,
        screen,
        severity: 'warning',
        kind: 'Components',
        title: `A copy of ${titleOf(component)}’s markup instead of the component`,
        where: where.join(' · '),
        places: [{ key: 'all', label: 'Every theme and size' }],
      },
    ];
  });
  return [...idle, ...copies];
}

/** Stops after each file, for the caller to let the page go on. */
export function* readComponents(
  design: Design,
  index: ComponentIndex,
  copied: Copy[],
): Generator<undefined, ComponentProblem[]> {
  const structure = yield* readStructure(design, index);
  return [...problemsOf(design, index, copied), ...structure];
}
