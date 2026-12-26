/* What Checks says of a design's components: one nothing uses, and markup that copies one by hand.
   Read from the files, once for a version, after the page has drawn. */
import { useEffect, useState } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { counted, type Problem } from '../checks/problems.js';
import { copiesIn } from './componentCopies.js';
import { isPiece, useComponentIndex, type ComponentIndex } from './componentUses.js';
import { titleOf, type Design, type ScreenDef } from './model.js';
import { onPart, partName } from './partName.js';

/** Stands in Checks' list for what is on no screen; no screen can have the name. */
export const COMPONENTS_ROW = '@components';

export type ComponentProblem = Problem &
  ({ source: 'unused'; component: string } | { source: 'copy'; at: ScreenDef; anchor: Anchor });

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
    places: [{ key: 'all', label: 'Components' }],
  };
}

function problemsOf(design: Design, index: ComponentIndex): ComponentProblem[] {
  const idle = [...index]
    .filter(([name, uses]) => uses.screens.length === 0 && !isPiece(design, name))
    .map(([name]) => unused(name));
  const copies = copiesIn(design).flatMap(({ component, screen, id, count }): ComponentProblem[] => {
    const at = design.screens.find((s) => s.id === screen);
    if (!at) return [];
    const anchor = { file: `screens/${screen}.html`, id };
    const on = onPart(partName(design, anchor, at.profiles[0], screen), id).replace(/^On/, 'on');
    const where = [at.title, on, ...(count > 1 ? [`${counted(count, 'copy', 'copies')}`] : [])];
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

/** Undefined until they are worked out. */
export function useComponentProblems(design: Design): ComponentProblem[] | undefined {
  const index = useComponentIndex(design, design.file.profiles[0]?.id ?? '');
  const [made, setMade] = useState<{ design: Design; problems: ComponentProblem[] }>();
  useEffect(() => {
    if (!index) return undefined;
    const soon = setTimeout(() => setMade({ design, problems: problemsOf(design, index) }));
    return () => clearTimeout(soon);
  }, [design, index]);
  return made?.design === design ? made.problems : undefined;
}
