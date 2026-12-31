/* The layout of the Brand page, composed as a brand guide's logo pages: which drawing stands where,
   on what ground and at what size. A section is there only when the design has what it needs.
   `board.ts` writes it as markup. Pure. */
import type { Item, Page } from './pages.js';

/** How large a drawing is shown: as large as its place up to `most` times its size, its longer side
    `side` px, or `tall` px high. */
export type Fit = { most: number } | { side: number } | { tall: number };

export interface Slot {
  /** The item it draws. */
  k: number;
  /** 0 where the item's comments are pinned; a further number each time it is drawn again. */
  copy: number;
  width: number;
  height: number;
  fit: Fit;
  /** Clear space drawn round it, in the drawing's own px. */
  pad?: number;
}

export interface Ground {
  name: 'light' | 'dark' | 'brand' | 'one-colour';
  skin: string;
  /** The brand colour it is, by its token. */
  colour?: string | undefined;
}

export interface Cell {
  slot: Slot;
  said?: string;
  ground?: Ground;
  /** It stands in a browser tab with this product's name. */
  tab?: true;
}

export interface Section {
  title: string;
  columns: number;
  cells: Cell[];
  /** Brand colours, by item. */
  swatches?: number[];
}

/** The width a board is laid out for where it is not measured. */
export const WIDE = 1000;

const GAP = 24;
const SIDE = 40;
const GROUND = 24;
const SIZES = [16, 24, 32, 48];
const NAMES: Record<string, string> = {
  symbol: 'Symbol',
  horizontal: 'Horizontal',
  stacked: 'Stacked',
  wordmark: 'Wordmark',
};
const ONE_COLOUR = /(^|-)one-colour$/;

const kindOf = (item: Item) => item.drawing?.kind ?? '';

/** A kind by its plain name; a file without kinds by its own. */
function nameOf(item: Item): string {
  const kind = kindOf(item);
  if (!kind) return item.name;
  if (!ONE_COLOUR.test(kind)) return NAMES[kind] ?? kind;
  const of = kind.replace(ONE_COLOUR, '');
  return of ? `${NAMES[of] ?? of}, one colour` : 'One colour';
}

interface Drawings {
  items: Item[];
  main: number;
  symbol: number;
  icon: number;
  one: number[];
}

/** The main lockup is `horizontal`, else `symbol`, else the first drawing. */
function sort(items: Item[]): Drawings {
  const drawn = items.flatMap((item, k) => (item.drawing ? [k] : []));
  const of = (kind: string) => drawn.find((k) => kindOf(items[k] as Item) === kind) ?? -1;
  const one = drawn.filter((k) => ONE_COLOUR.test(kindOf(items[k] as Item)));
  const plain = drawn.find((k) => !one.includes(k) && kindOf(items[k] as Item) !== 'app-icon');
  const main = [of('horizontal'), of('symbol'), plain ?? -1, drawn[0] ?? 0].find((k) => k >= 0) as number;
  return { items, main, symbol: of('symbol'), icon: of('app-icon'), one };
}

/** Counts how often each item was drawn, so that the first place is its own. */
function counter() {
  const drawn = new Map<number, number>();
  return (k: number, place: Omit<Slot, 'k' | 'copy'>): Slot => {
    const copy = drawn.get(k) ?? 0;
    drawn.set(k, copy + 1);
    return { k, copy, ...place };
  };
}

type Draw = ReturnType<typeof counter>;

interface Making {
  drawings: Drawings;
  brand: NonNullable<Page['brand']>;
  inner: number;
  draw: Draw;
}

const columnsIn = (inner: number, least: number, most: number) =>
  Math.max(1, Math.min(most, Math.floor((inner + GAP) / (least + GAP))));

const widthIn = (inner: number, columns: number) => Math.floor((inner - GAP * (columns - 1)) / columns);

function logo({ drawings, inner, draw }: Making): Section {
  const { main, items } = drawings;
  const height = Math.round(Math.max(120, Math.min(240, inner * 0.3)));
  const slot = draw(main, { width: Math.min(640, inner), height, fit: { most: 6 } });
  return { title: 'Logo', columns: 1, cells: [{ slot, said: nameOf(items[main] as Item) }] };
}

function versions({ drawings: { items, main, icon, one }, inner, draw }: Making): Section {
  const others = items.flatMap((item, k) => (item.drawing && k !== main && k !== icon && !one.includes(k) ? [k] : []));
  const columns = columnsIn(inner, 200, 3);
  const place = { width: Math.round(widthIn(inner, columns) * 0.85), height: 112, fit: { most: 2 } };
  const cells = others.map((k) => ({ slot: draw(k, place), said: nameOf(items[k] as Item) }));
  return { title: 'Versions', columns, cells };
}

/** On the brand colour the main lockup's one-colour version stands, where there is one. */
function reversed({ items, main, one }: Drawings): number {
  const own = `${kindOf(items[main] as Item)}-one-colour`;
  return one.find((k) => [own, 'one-colour'].includes(kindOf(items[k] as Item))) ?? main;
}

function backgrounds({ drawings, brand, inner, draw }: Making): Section {
  const { items, main, one } = drawings;
  const columns = columnsIn(inner, 240, 2);
  const place = { width: widthIn(inner, columns) - 2 * GROUND, height: 112, fit: { most: 3 } };
  const on = (k: number, said: string, ground: Ground): Cell => ({ slot: draw(k, place), said, ground });
  const colours = items.filter((item) => !item.drawing).map((item) => item.name);
  const colour = colours.find((name) => name === 'color.brand-primary') ?? colours[0];
  // The one-colour versions first: their comments are pinned there, not on the brand colour.
  const single = one.map((k) => {
    const said = one.length === 1 ? 'One colour' : nameOf(items[k] as Item);
    return on(k, said, { name: 'one-colour', skin: brand.light });
  });
  const cells = [on(main, 'On light', { name: 'light', skin: brand.light })];
  if (brand.dark) cells.push(on(main, 'On dark', { name: 'dark', skin: brand.dark }));
  if (colour) cells.push(on(reversed(drawings), 'On brand colour', { name: 'brand', skin: brand.light, colour }));
  cells.push(...single);
  return { title: 'On backgrounds', columns, cells };
}

function clearSpace({ drawings, brand, inner, draw }: Making): Section {
  const { clear, min } = brand;
  const columns = clear !== undefined && min !== undefined ? columnsIn(inner, 240, 2) : 1;
  const place = { width: Math.min(480, widthIn(inner, columns)), height: 128 };
  const cells: Cell[] = [];
  if (clear !== undefined)
    cells.push({
      slot: draw(drawings.main, { ...place, fit: { most: 4 }, pad: clear }),
      said: `Clear space: ${clear} px on every side`,
    });
  if (min !== undefined)
    cells.push({ slot: draw(drawings.main, { ...place, fit: { tall: min } }), said: `Smallest size: ${min} px high` });
  const title = 'Clear space and smallest size';
  return { title: cells.length === 2 ? title : clear === undefined ? 'Smallest size' : 'Clear space', columns, cells };
}

function smallSizes({ drawings: { symbol }, inner, draw }: Making): Section {
  const columns = columnsIn(inner, 72, SIZES.length);
  const cells =
    symbol < 0
      ? []
      : SIZES.map((side) => ({ slot: draw(symbol, { width: 64, height: 64, fit: { side } }), said: `${side} px` }));
  return { title: 'Small sizes', columns, cells };
}

function appIcon({ drawings: { icon }, inner, draw }: Making): Section {
  const columns = columnsIn(inner, 240, 2);
  const cells: Cell[] =
    icon < 0
      ? []
      : [
          { slot: draw(icon, { width: 160, height: 160, fit: { most: 8 } }), said: 'Large' },
          { slot: draw(icon, { width: 32, height: 32, fit: { side: 32 } }), said: 'In a browser tab', tab: true },
        ];
  return { title: 'App icon', columns, cells };
}

function colours({ drawings: { items }, inner }: Making): Section {
  const swatches = items.flatMap((item, k) => (item.drawing ? [] : [k]));
  return { title: 'Brand colours', columns: columnsIn(inner, 160, 4), cells: [], swatches };
}

/** The page's sections, in their order, for a board `width` px wide. */
export function brandSections(page: Page, width: number): Section[] {
  if (!page.brand) return [];
  const making = {
    drawings: sort(page.items),
    brand: page.brand,
    inner: Math.max(160, width - 2 * SIDE),
    draw: counter(),
  };
  // In this order: an item's comments are pinned where it is first drawn.
  return [logo, versions, backgrounds, clearSpace, smallSizes, appIcon, colours]
    .map((section) => section(making))
    .filter((section) => section.cells.length > 0 || (section.swatches?.length ?? 0) > 0);
}
