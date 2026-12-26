/* The Matrix's slots: each a page that stays in the grid for as long as the pool is that large, and
   is given one cell after another. A slot is replaced when it changes, never edited, so a view draws
   again only those that did. */
import type { LoadPayload } from '../../../frame/protocol.js';
import { fitted } from './fitted.js';
import type { Viewport } from './matrixSize.js';
import { sameDrawing } from './sharing.js';

/** What a cell asks to have drawn. */
export interface CellSpec {
  payload: Omit<LoadPayload, 'key'>;
  viewport: Viewport;
  label: string;
  screen: string;
  skin: string;
}

/** What a slot's frame was last asked to draw; `turn` is one more for every drawing. */
export interface Held extends CellSpec {
  turn: number;
}

/** Where a slot stands, in the grid's scrolled content, and how its page stands in it. */
export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  scale: number;
  /** A row's end, whose corners are round once the grid is zoomed. */
  end: 'first' | 'last' | null;
}

export interface Slot {
  id: number;
  held?: Held;
  cell: Element | null;
  place?: Place;
  /** `silent`: the frame did not answer. */
  state: 'empty' | 'drawing' | 'drawn' | 'silent';
  /** Seen: never before the frame has answered for what the cell asks. */
  shown: boolean;
}

/** A slot's frame is one element for as long as the slot has this number. */
let ids = 0;
export const emptySlot = (): Slot => ({ id: (ids += 1), cell: null, state: 'empty', shown: false });

/** Whether what a slot holds is, pixel for pixel, what `spec` asks for. */
export function holds({ held, state }: Slot, spec: CellSpec): boolean {
  if (!held || state === 'silent') return false;
  const { width, height } = held.viewport;
  if (width !== spec.viewport.width || height !== spec.viewport.height) return false;
  if (held.payload === spec.payload) return true;
  const [a, b] = [fitted(held.payload), fitted(spec.payload)];
  return a.open === b.open && sameDrawing(a, b);
}

/** How near what a slot holds is to what `spec` asks for; 0 is the drawing itself. */
export function rankOf(slot: Slot, spec: CellSpec): number {
  if (holds(slot, spec)) return 0;
  const { held } = slot;
  if (!held || held.viewport.width !== spec.viewport.width || held.viewport.height !== spec.viewport.height) return 3;
  return held.screen === spec.screen && held.skin === spec.skin ? 1 : 2;
}

const PLACED = ['x', 'y', 'width', 'height', 'left', 'scale', 'end'] as const;
export const samePlace = (a: Place | undefined, b: Place) => a !== undefined && PLACED.every((k) => a[k] === b[k]);
