/* What Checks lists, in the order it is listed before the worst comes first: the page
   (DesignChecksScreen.tsx) and the renderer's list (listing.ts) put it together here. */
import type { BreakProblem } from './breakUi/breakProblems.js';
import type { CheckProblem } from './checkProblems.js';
import type { ComponentProblem } from './componentRead.js';
import type { StyleProblem } from './stylesInUse/problems.js';
import type { WayProblem } from './wayProblems.js';

export interface Listed {
  ways: WayProblem[];
  checks: CheckProblem[];
  breaks: BreakProblem[];
  components: ComponentProblem[];
  styles: StyleProblem[];
}

export const listedProblems = ({ ways, checks, breaks, components, styles }: Listed) => [
  ...ways,
  ...checks,
  ...breaks,
  ...components,
  ...styles,
];
