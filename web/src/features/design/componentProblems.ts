/* What Checks says of a design's components: one nothing uses, markup that copies one by hand, and
   what is written by hand or again instead of a component (componentWritten.ts); and of how its files
   are written (structure/problems.ts). Read from the files, once for a version, after the page has drawn. Warnings all: none stops an approval. */
import { useEffect, useState } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { counted, type Problem } from '../checks/problems.js';
import { copiesIn, type Copy } from './componentCopies.js';
import { readDesign, type Found } from './componentRead.js';
import { isPiece, useComponentIndex, type ComponentIndex } from './componentUses.js';
import { COMPONENTS_ROW, writtenProblems, type WrittenProblem } from './componentWritten.js';
import { titleOf, type Design, type ScreenDef } from './model.js';
import { onPart, partName } from './partName.js';
import { readStructure, type StructureProblem } from './structure/problems.js';

export { COMPONENTS_ROW };

export type ComponentProblem =
  | (Problem & ({ source: 'unused'; component: string } | { source: 'copy'; at: ScreenDef; anchor: Anchor }))
  | WrittenProblem
  | StructureProblem;

/** How long one turn of the reading takes before the page goes on. */
const TURN = 30;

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

function problemsOf(design: Design, index: ComponentIndex, copied: Copy[], found: Found): ComponentProblem[] {
  const idle = [...index]
    .filter(([name, uses]) => uses.screens.length === 0 && !isPiece(design, name))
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
  return [...idle, ...copies, ...writtenProblems(found)];
}

function* readAll(design: Design, index: ComponentIndex, copied: Copy[]): Generator<undefined, ComponentProblem[]> {
  const found = yield* readDesign(design, copied);
  const structure = yield* readStructure(design, index);
  return [...problemsOf(design, index, copied, found), ...structure];
}

/** Reads a turn at a time; the call it returns stops it. */
function reading(design: Design, index: ComponentIndex, done: (problems: ComponentProblem[]) => void) {
  let soon = 0;
  let steps: Generator<undefined, ComponentProblem[]> | undefined;
  const turn = () => {
    const from = performance.now();
    steps ??= readAll(design, index, copiesIn(design));
    let step = steps.next();
    while (!step.done && performance.now() - from < TURN) step = steps.next();
    if (step.done) done(step.value);
    else soon = window.setTimeout(turn);
  };
  soon = window.setTimeout(turn);
  return () => window.clearTimeout(soon);
}

/** Undefined until they are worked out. */
export function useComponentProblems(design: Design): ComponentProblem[] | undefined {
  const index = useComponentIndex(design, design.file.profiles[0]?.id ?? '');
  const [made, setMade] = useState<{ design: Design; problems: ComponentProblem[] }>();
  useEffect(
    () => (index ? reading(design, index, (problems) => setMade({ design, problems })) : undefined),
    [design, index],
  );
  return made?.design === design ? made.problems : undefined;
}
