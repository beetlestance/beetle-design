/** The renderer uses the viewer's planner and payload builder, with no React or session. */
export { parseDesign, drawingOf, sourceOf } from './src/features/design/model.js';
export { withBoards, isBoard } from './src/features/design/boards.js';
export { sizedDesign, textSuffix } from './src/features/design/textSize.js';
export { planOf, type Unit, type Drawing } from './src/features/design/changed/plan.js';
export { ANSWER_MS } from './src/features/design/changed/eyes.js';
export type * as Driver from './driver.js';
export { runScreen, type Control } from './src/features/design/breaking/run.js';
export { perState, profileOf, type ScreenContent } from './src/features/design/breaking/screen.js';
export type { Run } from './src/features/design/breaking/results.js';
export { checkName, loadName, styleName } from './src/features/design/checkJobs.js';
export { heldHash, type Held } from './src/features/design/drawnFrom.js';
export { heldOf } from './src/features/design/stamp.js';
export type { LoadPayload } from './frame/protocol.js';
