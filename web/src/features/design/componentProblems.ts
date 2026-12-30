/* componentRead.ts's findings for the page: read once for a version, after the page has drawn. */
import { useEffect, useState } from 'react';
import { copiesIn } from './componentCopies.js';
import { COMPONENTS_ROW } from './componentFiles.js';
import { readComponents, type ComponentProblem } from './componentRead.js';
import type { ComponentIndex } from './componentUses.js';
import type { Design } from './model.js';
import { useComponentIndex } from './useComponentIndex.js';

export { COMPONENTS_ROW, type ComponentProblem };

/** How long one turn of the reading takes before the page goes on. */
const TURN = 30;

/** Reads a turn at a time; the call it returns stops it. */
function reading(design: Design, index: ComponentIndex, done: (problems: ComponentProblem[]) => void) {
  let soon = 0;
  let steps: Generator<undefined, ComponentProblem[]> | undefined;
  const turn = () => {
    const from = performance.now();
    steps ??= readComponents(design, index, copiesIn(design));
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
