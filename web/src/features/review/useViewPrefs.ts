import { useCallback, useState } from 'react';

export const SURROUNDS = ['dark', 'mid', 'light'] as const;
export const SIZES = ['fit', 'width', 'actual'] as const;
/** The dock's comparison with the board: beside it, alone, swiped, diffed, or beside the other skin. */
export const COMPARES = ['board', 'shot', 'swipe', 'diff', 'skins'] as const;
/** Matrix thumbnail heights that − and + step through; Fit is the default and sits between. */
export const SCALE_STEPS = [64, 80, 96, 120, 150, 190, 240, 300, 380] as const;
export const FRAMES = ['crop', 'whole'] as const;
export const DOCKS = ['pinned', 'auto'] as const;
export const ORDERS = ['review', 'section'] as const;

export type Surround = (typeof SURROUNDS)[number];
export type Size = (typeof SIZES)[number];
export type Compare = (typeof COMPARES)[number];
export type Scale = 'fit' | (typeof SCALE_STEPS)[number];
export type Frame = (typeof FRAMES)[number];
export type DockMode = (typeof DOCKS)[number];
export type QueueOrder = (typeof ORDERS)[number];

export interface ViewPrefs {
  surround: Surround;
  size: Size;
  compare: Compare;
  /** Matrix: thumbnail height (Fit fills the width), and whether a tile is cropped from the top or shows the whole page. */
  scale: Scale;
  frame: Frame;
  /** Review: the dock pinned (always shown) or hiding until wanted (`p`). */
  dock: DockMode;
  /** Review: the queue in review order (comment and problem groups) or in section order. */
  order: QueueOrder;
}

const KEY = 'beetle-design.review.view';
const DEFAULTS: ViewPrefs = {
  surround: 'dark',
  size: 'fit',
  compare: 'board',
  scale: 'fit',
  frame: 'crop',
  dock: 'pinned',
  order: 'review',
};

/** The three sizes used before Fit map onto steps. */
const LEGACY_SCALES: Record<string, Scale> = { small: 96, medium: 150, large: 240 };

function pickScale(value: unknown): Scale {
  if (typeof value === 'string' && Object.hasOwn(LEGACY_SCALES, value)) return LEGACY_SCALES[value] ?? 'fit';
  return SCALE_STEPS.includes(value as (typeof SCALE_STEPS)[number]) ? (value as Scale) : 'fit';
}

function pickOne<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** A phone-width window starts on one image (Alone); a stored choice still wins. */
const PHONE = 560;
const firstCompare = (): Compare => (window.innerWidth <= PHONE ? 'shot' : DEFAULTS.compare);

/** Stored values are checked like any input; an unknown value falls back to the default. */
function read(): ViewPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof ViewPrefs, unknown>>;
    return {
      surround: pickOne(raw.surround, SURROUNDS, DEFAULTS.surround),
      size: pickOne(raw.size, SIZES, DEFAULTS.size),
      compare: pickOne(raw.compare, COMPARES, firstCompare()),
      scale: pickScale(raw.scale),
      frame: pickOne(raw.frame, FRAMES, DEFAULTS.frame),
      dock: pickOne(raw.dock, DOCKS, DEFAULTS.dock),
      order: pickOne(raw.order, ORDERS, DEFAULTS.order),
    };
  } catch {
    return { ...DEFAULTS, compare: firstCompare() };
  }
}

export const nextOf = <T>(list: readonly T[], value: T): T => list[(list.indexOf(value) + 1) % list.length] as T;

/** Surround, size, comparison, the dock's pin, the queue order, and the matrix's scale and
    framing, remembered in this browser
    (decision 012: the reviewer chooses). */
export function useViewPrefs(): [ViewPrefs, (change: Partial<ViewPrefs>) => void] {
  const [prefs, setPrefs] = useState(read);
  const update = useCallback((change: Partial<ViewPrefs>) => {
    setPrefs((old) => {
      const next = { ...old, ...change };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage can be full or blocked; the choice still applies to this page.
      }
      return next;
    });
  }, []);
  return [prefs, update];
}
