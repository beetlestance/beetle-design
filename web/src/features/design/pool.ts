/* A fixed pool of live pages for the design's Matrix. An `<iframe>` costs far more to make and to
   let go of than to draw in, so scrolling gives the same ones other cells: as many as the grid can
   show at once, in bounded batches, the middle of the grid first. */
import type { Frame } from '../review/useViewPrefs.js';
import { workers } from './workers.js';
import { ANSWER_MS, type FrameResult } from './LiveFrame.js';
import { OUT_OF_VIEW, orderOf, placeOf, scrollSpeed } from './poolGeometry.js';
import { emptySlot, holds, rankOf, samePlace, type CellSpec, type Slot } from './poolSlots.js';

/** Track approaching cells so a scroll can place them without waiting for an observer callback. */
const NEAR = '160px 0px';
/** Drawings asked for and not answered. */
const AT_ONCE = workers() === 1 ? 2 : 8;
/** A grid scrolled no further for this long has stopped. */
const STILL_MS = 120;
/** Preserve recently seen frames during short pauses in scrolling. */
const TRIM_MS = 600;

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
  idle: boolean;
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
  for (const cell of covered) if (!pool.marked.has(cell)) cell.setAttribute('data-drawn', '');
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
  if (!found) return false;
  const { slot, rank } = found;
  // An unchanged, already painted page can move with its cell in this same commit.
  if (rank === 0) {
    set(pool, slot, { cell, shown: true });
    return false;
  }
  if (!mayDraw) return false;
  const held = { ...spec, turn: (slot.held?.turn ?? 0) + 1 };
  const next = set(pool, slot, { cell, held, shown: false, state: 'drawing' });
  // A frame that did not answer is not asked again: another takes its place.
  if (slot.state === 'silent') set(pool, next, { id: emptySlot().id });
  return true;
}

function wanting(pool: Pool, view: DOMRect, boxes: Map<Element, DOMRect>): Wanting[] {
  const direction = pool.speed.direction();
  return [...pool.near]
    .flatMap((cell) => {
      const spec = pool.cells.get(cell);
      const box = cell.getBoundingClientRect();
      boxes.set(cell, box);
      return spec ? [{ cell, spec, order: orderOf(view, box, direction) }] : [];
    })
    .sort((a, b) => a.order - b.order);
}

function place(pool: Pool, outer: DOMRect, boxes: Map<Element, DOMRect>) {
  const { grid, frame } = pool;
  if (!grid) return;
  for (const slot of pool.slots) {
    const spec = slot.cell && pool.cells.get(slot.cell);
    if (!slot.cell || !spec) continue;
    const next = placeOf(grid, slot.cell, spec.viewport, frame, {
      outer,
      box: boxes.get(slot.cell) ?? slot.cell.getBoundingClientRect(),
    });
    if (!samePlace(slot.place, next)) set(pool, slot, { place: next });
  }
}

/** Grow only for visible cells. While scrolling, recycle the high-water mark of slots
    instead of mounting another row ahead of the viewport. */
function fit(pool: Pool, keep: ReadonlySet<Element>) {
  if (pool.idle && pool.slots.length > keep.size) {
    const spare = pool.slots.filter((s) => !s.cell || !keep.has(s.cell));
    const drop = new Set(spare.slice(0, pool.slots.length - keep.size));
    pool.slots = pool.slots.filter((s) => !drop.has(s));
  }
  const missing = keep.size - pool.slots.length;
  if (missing > 0) pool.slots = [...pool.slots, ...Array.from({ length: missing }, emptySlot)];
}

/** Matches the slots to the cells near the view. What is asked for is chosen only now, so a cell
    that has left is never drawn. */
function pump(pool: Pool) {
  pool.queued = false;
  if (!pool.grid) return;
  const outer = pool.grid.getBoundingClientRect();
  const boxes = new Map<Element, DOMRect>();
  const wanted = wanting(pool, outer, boxes).filter((w) => w.order < OUT_OF_VIEW);
  const keep = new Set(wanted.map((w) => w.cell));
  fit(pool, keep);
  const still = !pool.speed.fast();
  let drawing = pool.slots.filter((s) => s.state === 'drawing').length;
  for (const want of wanted) {
    if (pool.slots.some((s) => s.cell === want.cell)) continue;
    if (give(pool, want, keep, still && drawing < AT_ONCE)) drawing += 1;
  }
  place(pool, outer, boxes);
  tell(pool);
}

function later(pool: Pool) {
  if (pool.queued) return;
  pool.queued = true;
  requestAnimationFrame(() => pump(pool));
}

function watch(pool: Pool, cell: Element) {
  // The row window already limits mounted cells. Measure additions on the first pass
  // instead of waiting for an asynchronous intersection notification.
  pool.near.add(cell);
  pool.seeing?.observe(cell);
  // A section that grows moves what follows it.
  const section = cell.closest('section');
  if (section) pool.sizing?.observe(section);
}

/** Watches the grid and its cells until the answer is called. */
function attach(pool: Pool, grid: HTMLElement) {
  let stopping: ReturnType<typeof setTimeout> | undefined;
  const trim = () => {
    pool.idle = true;
    later(pool);
  };
  pool.idle = true;
  let trimming: ReturnType<typeof setTimeout> | undefined;
  const scrolled = () => {
    pool.idle = false;
    later(pool);
    clearTimeout(trimming);
    trimming = setTimeout(trim, TRIM_MS);
    pool.speed.moved(grid);
    clearTimeout(stopping);
    stopping = setTimeout(() => later(pool), STILL_MS);
  };
  pool.grid = grid;
  pool.seeing = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        if (isIntersecting && pool.cells.has(target)) pool.near.add(target);
        else pool.near.delete(target);
      later(pool);
    },
    { root: grid, rootMargin: NEAR },
  );
  pool.sizing = new ResizeObserver(() => later(pool));
  pool.sizing.observe(grid);
  for (const cell of pool.cells.keys()) watch(pool, cell);
  grid.addEventListener('scroll', scrolled, { passive: true });
  pump(pool);
  return () => {
    clearTimeout(stopping);
    clearTimeout(trimming);
    grid.removeEventListener('scroll', scrolled);
    pool.seeing?.disconnect();
    pool.sizing?.disconnect();
    Object.assign(pool, { grid: null, seeing: undefined, sizing: undefined });
    pool.near.clear();
    // Pending animation callbacks must not retain the old grid's payloads.
    pool.slots = [];
    pool.told = [];
    for (const cell of pool.marked) cell.removeAttribute('data-drawn');
    pool.marked.clear();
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
  if (!silent && !next.shown) {
    // Only a reused page can still have another drawing on its surface.
    if (slot.held.turn === 1 && slot.cell) {
      set(pool, next, { shown: true });
      tell(pool);
    } else reveal(pool, next);
  }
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
    idle: false,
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
