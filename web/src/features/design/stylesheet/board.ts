/* A Stylesheet page as markup for the live frame, so that it is drawn with the design's own tokens,
   styles, components and motions, in the theme chosen. Token values reach the styles only as
   `var()`; text is escaped. */
import { brandSections, WIDE, type Cell, type Section, type Slot } from './brand.js';
import { variableOf, type Item, type Page } from './pages.js';

/** The page's own name; no screen of a design can take it. */
export const BOARD = 'bd style';
export const BOARD_FILE = `screens/${BOARD}.html`;

/** The `data-id`s by which a press and a pin find the page, an item and an item's drawing. */
export const PAGE_ID = 'bdp';
export const cellId = (k: number) => `bds${k}`;
export const useId = (k: number) => `bda${k}`;
/** A drawing on the Brand page: the item's own id where it is first drawn. */
export const slotId = ({ k, copy }: Pick<Slot, 'k' | 'copy'>) => (copy ? `${useId(k)}x${copy}` : useId(k));
/** A motion's Play, a press of which starts no comment. */
export const PLAY_ID = /^bdy\d+$/;

/** The room an artwork has in its cell, in the page's pixels. */
export const ART = { width: 160, height: 112 };

const escaped = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ACCENT = 'var(--color-accent,currentColor)';
const LINE = 'color-mix(in srgb,currentColor 18%,transparent)';

const CSS = `
.bd-sm{position:fixed;inset:0;overflow:auto;box-sizing:border-box;padding:32px 40px;font-size:13px}
.bd-sm *{box-sizing:border-box}
.bd-sm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:24px}
.bd-sm-grid.is-art{grid-template-columns:repeat(auto-fill,minmax(${ART.width}px,1fr))}
.bd-sm-grid.is-icons{grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:12px}
.is-art .bd-sm-name{overflow-wrap:anywhere}
.is-icons .bd-sm-name{font-size:12px;font-weight:400;overflow-wrap:anywhere}
.bd-sm-cell{display:flex;flex-direction:column;gap:2px;min-width:0;content-visibility:auto;contain-intrinsic-size:auto 120px}
.bd-sm-art{position:relative;display:flex;align-items:center;justify-content:center;width:${ART.width}px;height:${ART.height}px;overflow:hidden}
.bd-sm-art>div{display:flex;flex:none;align-items:center;justify-content:center;width:${ART.width}px;contain:layout}
.bd-sm-art>div>*{flex:none}
.bd-sm-blank{position:absolute;font-size:12px}
:where(.bd-sm-art svg[viewBox]:not([width]),.bd-br-slot svg[viewBox]:not([width])){width:${ART.width}px}
.bd-sm-icon{display:flex;align-items:center;height:40px}
.bd-sm-row{display:flex;align-items:center;gap:24px;min-height:96px;box-shadow:inset 0 -1px 0 ${LINE}}
.bd-sm-row.is-tight{min-height:68px}
.bd-sm-stage{display:flex;flex:1;align-items:center;min-width:0;overflow:hidden;padding:12px}
.bd-sm-facts{display:flex;flex-direction:column;gap:2px;width:180px;flex:none;overflow-wrap:anywhere}
.bd-sm-name{font-size:13px;font-weight:600;font-family:var(--font-family-code,ui-monospace,monospace)}
.bd-sm-meta{font-size:12px;color:color-mix(in srgb,currentColor 70%,transparent)}
.bd-sm-changed{display:inline-block;width:7px;height:7px;margin-right:6px;border-radius:50%;background:var(--color-info,currentColor)}
.bd-sm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.bd-sm-swatch{height:56px;margin-bottom:4px;border-radius:8px;box-shadow:inset 0 0 0 1px ${LINE}}
.bd-sm-track{position:relative;flex:1;height:24px;border-radius:12px;background:color-mix(in srgb,currentColor 9%,transparent)}
.bd-sm-dot{position:absolute;top:4px;left:calc(100% - 20px);width:16px;height:16px;border-radius:50%;background:${ACCENT}}
.bd-sm-sample{width:48px;height:48px;border-radius:8px;background:${ACCENT}}
.bd-sm-play{flex:none;min-height:32px;padding:0 16px;border:0;border-radius:16px;background:var(--color-surface,transparent);box-shadow:inset 0 0 0 1px ${LINE};color:inherit;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
.bd-sm-play:focus-visible{outline:2px solid currentColor;outline-offset:2px}
@keyframes bd-sm-run{from{left:4px}}
.bd-br{display:flex;flex-direction:column;gap:48px}
.bd-br-head{margin:0 0 16px;padding-bottom:8px;box-shadow:inset 0 -1px 0 ${LINE};font-size:13px;font-weight:600}
.bd-br-grid{display:grid;gap:24px;align-items:end}
.bd-br-cell{display:flex;flex-direction:column;gap:8px;min-width:0}
.bd-br-ground{align-items:center;padding:24px;border-radius:8px;box-shadow:inset 0 0 0 1px ${LINE};background:var(--color-bg,Canvas);color:var(--color-ink,var(--color-text,CanvasText))}
.bd-br-slot{position:relative;display:flex;align-items:center;max-width:100%;overflow:hidden}
:is(.bd-br>:first-child,.bd-br-ground) .bd-br-slot{justify-content:center;margin:0 auto}
.bd-br-slot:has(>.is-clear){overflow:visible}
.bd-br-size{position:relative;flex:none;contain:layout}
.bd-br-size>[data-bd-cell]{display:flex;align-items:center;justify-content:center;width:max-content}
.bd-br-size>[data-bd-cell]>*{flex:none}
.bd-br-size.is-clear{border-style:dashed;border-color:${ACCENT}}
.bd-br-size.is-clear>[data-bd-cell]{outline-style:dashed;outline-color:${ACCENT}}
.bd-br-tick{position:absolute;background:${ACCENT}}
.bd-br-tab{display:flex;align-items:center;gap:8px;align-self:flex-start;max-width:100%;padding:8px 16px;border-radius:12px 12px 0 0;box-shadow:inset 0 0 0 1px ${LINE};background:var(--color-surface,transparent)}
.bd-br-tab .bd-br-slot{flex:none}
.bd-br-product{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
`;

const times = (used: number) => (used === 0 ? 'unused' : used === 1 ? 'used once' : `used ${used} times`);

function named({ name }: Item, changed: boolean): string {
  const dot = changed
    ? '<span class="bd-sm-changed" aria-hidden="true"></span><span class="bd-sm-sr">Changed: </span>'
    : '';
  return `<span class="bd-sm-name">${dot}${escaped(name.replaceAll('.', '-'))}</span>`;
}

const meta = (text: string) => `<span class="bd-sm-meta">${escaped(text)}</span>`;

const facts = (item: Item, changed: boolean, said: string) =>
  `<span class="bd-sm-facts">${named(item, changed)}${meta(said)}</span>`;

/** The token it points at, where it has one, then the value it ends in. */
const given = ({ value = '', of }: Item) => (of ? `${of} · ${value}` : value);

const valued = (item: Item) => `${given(item)} · ${times(item.used ?? 0)}`;

const reading = (item: Item) => `var(${variableOf(item.name)})`;

const LENGTH = /^(-?[\d.]+(px|r?em|pt|%|v[wh])|(calc|clamp|min|max)\(.*\))$/;

/** Which property a type token is, by its value and name. */
function typeStyle(item: Item): string {
  const { name, value = '' } = item;
  if (/spacing|tracking/.test(name)) return `letter-spacing:${reading(item)}`;
  if (/leading|line/.test(name)) return `line-height:${reading(item)};white-space:normal;max-width:24ch`;
  if (LENGTH.test(value)) return `font-size:${reading(item)}`;
  if (/^\d+$/.test(value) || /weight/.test(name)) return `font-weight:${reading(item)}`;
  return `font-family:${reading(item)}`;
}

const SHAPES: Partial<Record<Page['id'], (item: Item) => string>> = {
  type: (item) => `<span style="white-space:nowrap;${typeStyle(item)}">Sphinx of black quartz, judge my vow</span>`,
  spacing: (item) => `<span style="height:24px;width:${reading(item)};background:${ACCENT}"></span>`,
  radius: (item) => `<span style="width:112px;height:56px;border-radius:${reading(item)};background:${ACCENT}"></span>`,
  shadow: (item) =>
    `<span style="width:160px;height:56px;border-radius:8px;background:var(--color-surface,transparent);box-shadow:${reading(item)}"></span>`,
};

/** A motion: the sample, what it is, and Play, which the rules below run it from. */
function motionRow(item: Item, k: number, changed: boolean): { row: string; rule: string } {
  const duration = /^[\d.]+m?s$/.test(item.value ?? '');
  const stage = item.motion
    ? `<span class="bd-sm-stage"><span class="bd-sm-sample bd-sm-m${k}"></span></span>`
    : `<span class="bd-sm-track"><span class="bd-sm-dot bd-sm-m${k}"></span></span>`;
  const run = item.motion
    ? `animation:${item.motion.as ?? `${item.name} 600ms ease both`}`
    : `animation:bd-sm-run ${duration ? `${reading(item)} ease` : `600ms ${reading(item)}`} both`;
  const said = item.motion ? (item.motion.as ?? 'not used') : valued(item);
  const play = `<button data-id="bdy${k}" class="bd-sm-play" type="button" tabindex="0" aria-label="Play ${escaped(item.name)}">Play</button>`;
  return {
    row: `<div data-id="${cellId(k)}" class="bd-sm-row">${stage}${facts(item, changed, said)}${play}</div>`,
    // Not while pressed, so that pressing again plays it again.
    rule: `.bd-sm-row:has(.bd-sm-play:focus:not(:active)) .bd-sm-m${k}{${run}}`,
  };
}

function motions(page: Page, changed: ReadonlySet<string>): string {
  const rows = page.items.map((item, k) => motionRow(item, k, changed.has(item.name)));
  const rules = rows.map((r) => r.rule).join('');
  return `<style>@media (prefers-reduced-motion:no-preference){${rules}}</style>${rows.map((r) => r.row).join('')}`;
}

const cell = (inside: string, k: number) => `<div data-id="${cellId(k)}" class="bd-sm-cell">${inside}</div>`;

/** How the artworks are drawn: how much smaller each is, and the `data-id`s of those that draw
    nothing. */
export interface Art {
  zooms: Record<string, number>;
  blank: ReadonlySet<string>;
  /** By index, the `data` a drawing that says words reads under (artContent.ts). */
  data?: Record<number, string>;
  /** The board's width and the product's name, which the Brand page is laid out with. */
  width?: number;
  product?: string;
}

/** One drawing as a use of its component, with the kind and the content it is asked with. */
function use({ drawing, name }: Item, k: number, id: string, data: Art['data']): string {
  const { component, kind } = drawing ?? { component: name };
  const asked =
    (kind === undefined ? '' : ` kind="${escaped(kind)}"`) + (data?.[k] ? ` data="${escaped(data[k])}"` : '');
  return `<ui-${component} data-id="${id}"${asked}></ui-${component}>`;
}

const nothing = (id: string, blank: Art['blank']) =>
  blank.has(id) ? '<span class="bd-sm-blank">Draws nothing here</span>' : '';

/** An artwork's cell, shown as a component sheet shows its own (`data-bd-cell`, frame/shown.ts):
    what the design's styles hide outside its place is revealed. */
function artCell(item: Item, k: number, { zooms, blank, data }: Art): string {
  return (
    `<div class="bd-sm-art"><div data-bd-cell="art" style="zoom:${zooms[useId(k)] ?? 1}">` +
    `${use(item, k, useId(k), data)}</div>${nothing(useId(k), blank)}</div>`
  );
}

/** The clear space as a measured guide: the margin dashed, with a mark as long as it is above and
    beside the drawing. The lines keep their width at any zoom. */
function guide(pad: number, zoom: number) {
  const line = 1 / zoom;
  const tick = (style: string) => `<span class="bd-br-tick" style="${style}"></span>`;
  const marks =
    tick(`top:${-pad}px;left:50%;width:${line}px;height:${pad}px`) +
    tick(`left:${-pad}px;top:50%;height:${line}px;width:${pad}px`);
  return {
    border: `padding:${pad}px;border-width:${line}px`,
    outline: `position:relative;outline-width:${line}px`,
    marks,
  };
}

function brandSlot(slot: Slot, item: Item, art: Art): string {
  const id = slotId(slot);
  const zoom = art.zooms[id] ?? 1;
  const clear = slot.pad === undefined ? undefined : guide(slot.pad, zoom);
  // The marks stand round the cell, whose one element stays the drawing.
  const drawn = `<div data-bd-cell="art"${clear ? ` style="${clear.outline}"` : ''}>${use(item, slot.k, id, art.data)}</div>`;
  const inside = clear ? `<div style="position:relative">${drawn}${clear.marks}</div>` : drawn;
  return (
    `<div class="bd-br-slot" style="width:${slot.width}px;height:${slot.height}px">` +
    `<div class="bd-br-size${clear ? ' is-clear' : ''}" style="zoom:${zoom}${clear ? `;${clear.border}` : ''}">${inside}</div>` +
    `${slot.copy ? '' : nothing(id, art.blank)}</div>`
  );
}

interface BrandBoard {
  page: Page;
  changed: ReadonlySet<string>;
  art: Art;
}

/** What a cell says under it, with the dot where its drawing is marked, once for each drawing. */
function caption({ page, changed }: BrandBoard, { slot, said }: Cell): string {
  const marked = slot.copy === 0 && changed.has((page.items[slot.k] as Item).name);
  if (!said && !marked) return '';
  const dot = marked
    ? '<span class="bd-sm-changed" aria-hidden="true"></span><span class="bd-sm-sr">Changed: </span>'
    : '';
  return `<span class="bd-sm-meta">${dot}${escaped(said ?? '')}</span>`;
}

function brandCell(board: BrandBoard, cell: Cell): string {
  const { slot, ground, tab } = cell;
  const drawn = brandSlot(slot, board.page.items[slot.k] as Item, board.art);
  if (tab)
    return `<div class="bd-br-cell"><div class="bd-br-tab">${drawn}<span class="bd-br-product">${escaped(board.art.product ?? '')}</span></div>${caption(board, cell)}</div>`;
  if (!ground) return `<div class="bd-br-cell">${drawn}${caption(board, cell)}</div>`;
  // The design's own theme for the ground, and a mark its styles can turn a drawing over by.
  const fill = ground.colour
    ? ` style="background:var(${variableOf(ground.colour)});color:var(--color-on-brand,var(--color-bg,Canvas))"`
    : '';
  return (
    `<div class="bd-br-cell"><div class="bd-br-cell bd-br-ground" data-skin="${ground.skin}" data-ground="${ground.name}"${fill}>` +
    `${drawn}</div>${caption(board, cell)}</div>`
  );
}

/** The colours as the Colours page draws them, without ids: they are commented on there. */
function brandSwatch({ page, changed }: BrandBoard, k: number): string {
  const item = page.items[k] as Item;
  return (
    `<div class="bd-br-cell"><span class="bd-sm-swatch" style="background:${reading(item)}"></span>` +
    `${named(item, changed.has(item.name))}${meta(given(item))}</div>`
  );
}

function brandSection(board: BrandBoard, { title, columns, cells, swatches }: Section): string {
  const inside = swatches ? swatches.map((k) => brandSwatch(board, k)) : cells.map((cell) => brandCell(board, cell));
  return (
    `<section><h2 class="bd-br-head">${title}</h2>` +
    `<div class="bd-br-grid" style="grid-template-columns:repeat(${columns},minmax(0,1fr))">${inside.join('')}</div></section>`
  );
}

function brand(board: BrandBoard): string {
  const sections = brandSections(board.page, board.art.width ?? WIDE);
  return `<div class="bd-br">${sections.map((section) => brandSection(board, section)).join('')}</div>`;
}

function cellsOf(page: Page, changed: ReadonlySet<string>, art: Art): string[] | undefined {
  const name = (item: Item) => named(item, changed.has(item.name));
  if (page.id === 'colours')
    return page.items.map((item, k) =>
      cell(
        `<span class="bd-sm-swatch" style="background:${reading(item)}"></span>${name(item)}` +
          `${meta(given(item))}${meta(times(item.used ?? 0))}`,
        k,
      ),
    );
  if (page.id === 'icons')
    return page.items.map((item, k) =>
      cell(
        `<span class="bd-sm-icon"><ui-icon data-id="${useId(k)}" kind="${escaped(item.name)}"></ui-icon></span>${name(item)}`,
        k,
      ),
    );
  if (page.id !== 'artwork') return undefined;
  return page.items.map((item, k) => cell(`${artCell(item, k, art)}${name(item)}`, k));
}

/** Rows, one item a line: the token pages of shapes, and Motion. */
function rows(page: Page, changed: ReadonlySet<string>): string {
  const shape = SHAPES[page.id];
  if (!shape) return motions(page, changed);
  const tight = page.id === 'spacing' ? ' is-tight' : '';
  return page.items
    .map(
      (item, k) =>
        `<div data-id="${cellId(k)}" class="bd-sm-row${tight}"><span class="bd-sm-stage">${shape(item)}</span>${facts(item, changed.has(item.name), valued(item))}</div>`,
    )
    .join('');
}

function bodyOf(page: Page, changed: ReadonlySet<string>, art: Art): string {
  if (page.brand) return brand({ page, changed, art });
  const cells = cellsOf(page, changed, art);
  if (!cells) return rows(page, changed);
  const look = { artwork: ' is-art', icons: ' is-icons' }[page.id as string] ?? '';
  return `<div class="bd-sm-grid${look}">${cells.join('')}</div>`;
}

/** The page's markup; `art` scales the drawings to their places. */
export function boardOf(page: Page, changed: ReadonlySet<string>, art: Art): string {
  return `<div data-id="${PAGE_ID}" class="bd-sm"><style>${CSS}</style>${bodyOf(page, changed, art)}</div>`;
}
