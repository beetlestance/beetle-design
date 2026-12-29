/* Play's interactions as the page lists and approves them (docs/system/designs.md#approving-interactions):
   those the installation found a control for, each with where it stands. Pure. */
import type { DesignReviewResponse, DesignWaysResponse } from '@beetle-design/contracts';
import { interactionsIn, type Interaction } from '@beetle-design/contracts/interactions';
import { viewing } from './actors.js';
import type { Design } from './model.js';
import { isUnfixed } from './places.js';

type Stand = DesignReviewResponse['interactions'][number];
type Comment = DesignReviewResponse['comments'][number];

export interface Item extends Interaction {
  /** The states of its screen it can start in, the default one first. */
  starts: string[];
  /** The comments made on a move of it that are not fixed. */
  open: number;
  /** One of them is fixed and waits to be checked. */
  fixed: boolean;
  approval?: Stand['approval'] | undefined;
  /** What was approved is not what it does now. */
  changed: boolean;
  approved: boolean;
}

const made = new WeakMap<Design, Map<string, Interaction>>();

/** Every interaction of the version's rules, read once. */
function interactionsOfDesign(design: Design) {
  const found = made.get(design) ?? interactionsIn(viewing(design, null).model, design.file.move);
  made.set(design, found);
  return found;
}

const pairOf = (from: string, to: string) => `${from}>${to}`;

/** The comments that were made on a move, by the screens it went between. */
function moved(comments: readonly Comment[]) {
  const out = new Map<string, Comment[]>();
  for (const comment of comments) {
    if (!comment.move || comment.status === 'resolved') continue;
    const key = pairOf(comment.move.from.screen, comment.move.to.screen);
    const known = out.get(key);
    if (known) known.push(comment);
    else out.set(key, [comment]);
  }
  return out;
}

/** Whether the move is one the interaction makes: to where it leads, by its motion. */
const isOf = ({ goes }: Interaction, { move }: Comment) =>
  goes.some((g) => move && g.target === `${move.to.screen}.${move.to.state}` && g.move === move.motion);

export function itemsOf(
  design: Design,
  listed: DesignWaysResponse['interactions'],
  review: DesignReviewResponse | undefined,
): Item[] {
  const all = interactionsOfDesign(design);
  const stands = new Map((review?.interactions ?? []).map((s) => [s.name, s]));
  const said = moved(review?.comments ?? []);
  return listed.flatMap(({ name, states }) => {
    const found = all.get(name);
    if (!found) return [];
    const comments = (said.get(pairOf(found.screen, found.to)) ?? []).filter((c) => isOf(found, c));
    const stand = stands.get(name);
    const changed = stand?.changed === true;
    return {
      ...found,
      starts: states,
      open: comments.filter(isUnfixed).length,
      fixed: comments.some((c) => c.status === 'fixed'),
      approval: stand?.approval,
      changed,
      approved: stand !== undefined && !changed,
    };
  });
}
