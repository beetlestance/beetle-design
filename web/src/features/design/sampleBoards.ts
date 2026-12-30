/* The pages the checks draw of the components with a sample: each component alone, as its page in
   Review has it, without the names under its kinds, which are the viewer's own words. */
import { boardId, type Board } from './boards.js';
import { boardOf, labelOf, stageOf } from './componentBoard.js';
import { isPiece } from './componentUses.js';
import { titleOf, type Design } from './model.js';

const made = new WeakMap<Design, Board[]>();

function boardFor(design: Design, component: string): Board {
  const uses = { total: 0, screens: [], kinds: [] };
  const staged = stageOf(design, [{ name: component, uses }], {});
  const screen = { ...staged.screen, id: boardId(component), title: titleOf(component), profiles: [first(design)] };
  return {
    component,
    screen,
    html: boardOf(staged, { room: 1, bare: true }),
    fixture: staged.fixture,
    schema: staged.design.schema,
    kinds: staged.kinds.map((_, k) => labelOf(staged, k)),
  };
}

/** A sample's content is the same in every profile. */
const first = (design: Design) => design.file.profiles[0]?.id ?? '';

export function boardsOf(design: Design): Board[] {
  const known = made.get(design);
  if (known) return known;
  const boards = Object.keys(design.samples)
    .filter((name) => Object.hasOwn(design.components, name) && !isPiece(design, name))
    .sort()
    .map((name) => boardFor(design, name));
  made.set(design, boards);
  return boards;
}
