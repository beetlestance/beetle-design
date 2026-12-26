/* A fixed pool of live pages for the design's Matrix. An `<iframe>` costs far more to make and to
   let go of than to draw in, so scrolling gives the same ones other cells: as many as the grid can
   show and one row more, at most two of them drawing at a time, the middle of the grid first. */
import type { Frame } from '../review/useViewPrefs.js';
import { ANSWER_MS, type FrameResult } from './LiveFrame.js';
import { capacityOf, orderOf, placeOf, scrollSpeed } from './poolGeometry.js';
import { emptySlot, holds, rankOf, samePlace, type CellSpec, type Slot } from './poolSlots.js';

/** Cells this near above or below the grid's view may be drawn before they are scrolled to. */
const NEAR = '160px 0px';
/** Drawings asked for and not answered. */
const AT_ONCE = 2;
/** A grid scrolled no further for this long has stopped. */
const STILL_MS = 120;

interface Pool {
  cells: Map<Element, CellSpec>;
  near: Set<Element>;
  slots: Slot[];
  /** The slots as the view was last told of them. */
  told: readonly Slot[];
  listeners: Set<() => void>;
  /** The cells marked as covered by their picture. */
  marked: Set<Element>;
  grid: HTMLElement | null;
  frame: Frame | undefined;
  speed: ReturnType<typeof scrollSpeed>;
  seeing?: IntersectionObserver | undefined;
  sizing?: ResizeObserver | undefined;
  queued: boolean;
}

interface Wanting {
  cell: Element;
  spec: CellSpec;
  order: number;
}

function set(pool: Pool, slot: Slot, changes: Partial<Slot>): Slot {
  const next = { ...slot, ...changes };
  pool.slots = pool.slots.map((s) => (s.id === slot.id ? next : s));
  return next;
}

/** A covered cell hides its placeholder. */
function mark(pool: Pool) {
  const covered = new Set(pool.slots.flatMap((s) => (s.shown && s.cell ? [s.cell] : [])));
  for (const cell of pool.marked) if (!covered.has(cell)) cell.removeAttribute('data-drawn');
  for (const cell of covered) cell.setAttribute('data-drawn', '');
  pool.marked = covered;
}

function tell(pool: Pool) {
  if (pool.slots.length === pool.told.length && pool.slots.every((s, i) => s === pool.told[i])) return;
  pool.told = pool.slots;
  mark(pool);
  for (const listener of pool.listeners) listener();
}

const unbind = (pool: Pool, slot: Slot) => set(pool, slot, { cell: null, shown: false });

/** Shows a slot two frames on, when its page has painted what it answered for, if it is still for
    the same cell and drawing. */
function reveal(pool: Pool, { id, cell, held }: Slot) {
  if (!cell) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const slot = pool.slots.find((s) => s.id === id);
      if (!slot || slot.cell !== cell || slot.held?.turn !== held?.turn || slot.state !== 'drawn') return;
      set(pool, slot, { shown: true });
      tell(pool);
    }),
  );
}

/** Follows the grid: as many slots as it can show, fewer only when it needs far fewer. */
function resize(pool: Pool, sample: Element) {
  const need = pool.grid && capacityOf(pool.grid, sample as HTMLElement);
  if (!need) return;
  const have = pool.slots.length;
  if (need > have) pool.slots = [...pool.slots, ...Array.from({ length: need - have }, emptySlot)];
  if (need >= have * 0.7) return;
  const worth = (s: Slot) => (s.cell ? (pool.near.has(s.cell) ? 3 : 2) : s.held ? 1 : 0);
  const gone = new Set([...pool.slots].sort((a, b) => worth(a) - worth(b)).slice(0, have - need));
  // Those that stay keep their order, so none of their frames is moved.
  pool.slots = pool.slots.filter((s) => !gone.has(s));
}

/** The slot for a cell: one holding its drawing, then one of its size, screen and theme, then of its
    size; among equals an unused one, and none that another cell in `keep` has. */
function choose(pool: Pool, spec: CellSpec, keep: ReadonlySet<Element>) {
  const far = (s: Slot) => (s.cell ? Math.abs((s.place?.y ?? 0) - (pool.grid?.scrollTop ?? 0)) : Infinity);
  let best: { slot: Slot; rank: number } | undefined;
  for (const slot of pool.slots) {
    if (slot.state === 'drawing' || (slot.cell && keep.has(slot.cell))) continue;
    const rank = rankOf(slot, spec);
    if (!best || rank < best.rank || (rank === best.rank && far(slot) > far(best.slot))) best = { slot, rank };
  }
  return best;
}

/** Gives a cell a slot: at once where its drawing is held, else only if another may be asked for. */
function give(pool: Pool, { cell, spec }: Wanting, keep: ReadonlySet<Element>, mayDraw: boolean) {
  const found = choose(pool, spec, keep);
  if (!found) return;
  const { slot, rank } = found;
  if (rank === 0) return reveal(pool, set(pool, slot, { cell, shown: false }));
  if (!mayDraw) return;
  const held = { ...spec, turn: (slot.held?.turn ?? 0) + 1 };
  const next = set(pool, slot, { cell, held, shown: false, state: 'drawing' });
  // A frame that did not answer is not asked again: another takes its place.
  if (slot.state === 'silent') set(pool, next, { id: emptySlot().id });
}

function wanting(pool: Pool, view: DOMRect): Wanting[] {
  return [...pool.near]
    .flatMap((cell) => {
      const spec = pool.cells.get(cell);
      return spec ? [{ cell, spec, order: orderOf(view, cell.getBoundingClientRect()) }] : [];
    })
    .sort((a, b) => a.order - b.order);
}

function place(pool: Pool) {
  const { grid, frame } = pool;
  if (!grid) return;
  for (const slot of pool.slots) {
    const spec = slot.cell && pool.cells.get(slot.cell);
    if (!slot.cell || !spec) continue;
    const next = placeOf(grid, slot.cell, spec.viewport, frame);
    if (!samePlace(slot.place, next)) set(pool, slot, { place: next });
  }
}

/** Matches the slots to the cells near the view. What is asked for is chosen only now, so a cell
    that has left is never drawn. */
function pump(pool: Pool) {
  pool.queued = false;
  if (!pool.grid) return;
  const near = wanting(pool, pool.grid.getBoundingClientRect());
  if (near[0]) resize(pool, near[0].cell);
  const wanted = near.slice(0, pool.slots.length);
  const keep = new Set(wanted.map((w) => w.cell));
  const still = !pool.speed.fast();
  for (const want of wanted) {
    if (pool.slots.some((s) => s.cell === want.cell)) continue;
    const drawing = pool.slots.filter((s) => s.state === 'drawing').length;
    give(pool, want, keep, still && drawing < AT_ONCE);
  }
  place(pool);
  tell(pool);
}

function later(pool: Pool) {
  if (pool.queued) return;
  pool.queued = true;
  queueMicrotask(() => pump(pool));
}

function watch(pool: Pool, cell: Element) {
  pool.seeing?.observe(cell);
  // A section that grows moves what follows it.
  const section = cell.closest('section');
  if (section) pool.sizing?.observe(section);
}

/** Watches the grid and its cells until the answer is called. */
function attach(pool: Pool, grid: HTMLElement) {
  let stopping: ReturnType<typeof setTimeout> | undefined;
  const scrolled = () => {
    pool.speed.moved(grid);
    clearTimeout(stopping);
    stopping = setTimeout(() => later(pool), STILL_MS);
  };
  pool.grid = grid;
  pool.seeing = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        if (isIntersecting) pool.near.add(target);
        else pool.near.delete(target);
      later(pool);
    },
    { root: grid, rootMargin: NEAR },
  );
  pool.sizing = new ResizeObserver(() => later(pool));
  pool.sizing.observe(grid);
  for (const cell of pool.cells.keys()) watch(pool, cell);
  grid.addEventListener('scroll', scrolled, { passive: true });
  return () => {
    clearTimeout(stopping);
    grid.removeEventListener('scroll', scrolled);
    pool.seeing?.disconnect();
    pool.sizing?.disconnect();
    Object.assign(pool, { grid: null, seeing: undefined, sizing: undefined });
    pool.near.clear();
  };
}

/** A cell is here, or asks for something else now. */
function join(pool: Pool, cell: Element, spec: CellSpec) {
  const known = pool.cells.has(cell);
  pool.cells.set(cell, spec);
  const slot = pool.slots.find((s) => s.cell === cell);
  if (slot && !holds(slot, spec)) unbind(pool, slot);
  if (!known) watch(pool, cell);
  later(pool);
}

function leave(pool: Pool, cell: Element) {
  if (!pool.cells.delete(cell)) return;
  pool.near.delete(cell);
  pool.seeing?.unobserve(cell);
  const slot = pool.slots.find((s) => s.cell === cell);
  if (slot) unbind(pool, slot);
  later(pool);
}

function answered(pool: Pool, id: number, result: FrameResult) {
  const slot = pool.slots.find((s) => s.id === id);
  if (!slot?.held) return;
  // `ms` is the whole wait only when nothing came (LiveFrame.tsx). A page with a problem shows
  // what could be drawn of it.
  const silent = !result.ok && result.ms === ANSWER_MS;
  const next = set(pool, slot, { state: silent ? 'silent' : 'drawn' });
  if (!silent && !next.shown) reveal(pool, next);
  later(pool);
}

export function createPool() {
  const pool: Pool = {
    cells: new Map(),
    near: new Set(),
    slots: [],
    told: [],
    listeners: new Set(),
    marked: new Set(),
    grid: null,
    frame: undefined,
    speed: scrollSpeed(),
    queued: false,
  };
  return {
    attach: (grid: HTMLElement) => attach(pool, grid),
    join: (cell: Element, spec: CellSpec) => join(pool, cell, spec),
    leave: (cell: Element) => leave(pool, cell),
    answered: (id: number, result: FrameResult) => answered(pool, id, result),
    /** How a page stands in its cell; undefined once zoomed. */
    stand: (frame: Frame | undefined) => {
      pool.frame = frame;
      later(pool);
    },
    /** Lets go of every page not near the view. */
    release: () => {
      pool.slots = pool.slots.filter((s) => s.cell && pool.near.has(s.cell));
      tell(pool);
    },
    subscribe: (listener: () => void) => {
      pool.listeners.add(listener);
      return () => void pool.listeners.delete(listener);
    },
    slots: () => pool.told,
  };
}

export type FramePoolStore = ReturnType<typeof createPool>;
