/* Comments on the Stylesheet's pages. Colours to Motion keep their own: the page and, when an item
   was pressed, its token or motion by name (`style`). Icons, Brand and Artwork keep the comment on a
   component: `icon` with the kind as its variant, or the drawing's own. Pure. */
import type { DesignComment, DesignCommentRequest } from '@beetle-design/contracts';
import type { Anchor, Hit } from '../../../../frame/protocol.js';
import { templateRoot } from '../componentUses.js';
import { elementIn } from '../elements.js';
import type { Design } from '../model.js';
import type { Placed } from '../places.js';
import { BOARD_FILE, cellId, PAGE_ID, useId as artUse } from './board.js';
import { ICON, isDrawn, pageOfComponent, pagesOf, type Item, type Page, type PageId } from './pages.js';

type Commented = Pick<DesignComment, 'component' | 'variant' | 'style'>;

/** The pages with the items they hold; which skin does not matter to that. */
export const namedPages = (design: Design): Page[] => pagesOf(design, design.file.skins[0]?.id ?? '');

/** The page that shows this comment, when it is one of the Stylesheet's. */
export function pageOfComment(design: Design, { component, style }: Commented): PageId | undefined {
  if (style) return style.page;
  return component === undefined ? undefined : pageOfComponent(design, component);
}

/** Whether the version still has the token or motion, or, for a comment on the page alone, the page. */
export function styleHeld(design: Design, { page, name }: NonNullable<DesignComment['style']>): boolean {
  const found = namedPages(design).find((p) => p.id === page);
  return !!found && (name === undefined || found.items.some((item) => item.name === name));
}

/** Which of the page's items a comment is on; -1 for the page. */
function itemOf(page: Page, { component, variant = '', style }: Commented): number {
  const kind = /\bkind=([\w-]+)/.exec(variant)?.[1];
  if (page.id !== 'icons' && isDrawn(page.id) && !style) {
    const of = (item: Item, wanted?: string) =>
      item.drawing?.component === component && (wanted === undefined || item.drawing?.kind === wanted);
    // A comment from before its file had this kind, or any, goes to the file's first drawing.
    const exact = page.items.findIndex((item) => of(item, kind));
    return exact < 0 ? page.items.findIndex((item) => of(item)) : exact;
  }
  const name = style ? style.name : page.id === 'icons' ? kind : component;
  return page.items.findIndex((item) => item.name === name);
}

const onBoard = (id: string): Anchor => ({ file: BOARD_FILE, id });

/** Where a comment's pin stands on its page: on the element of its item's drawing, on the item, or on
    the page. */
export function anchorOn(page: Page, { comment, spot }: Placed): Anchor {
  const k = itemOf(page, comment);
  if (k < 0) return onBoard(PAGE_ID);
  const drawn = isDrawn(page.id);
  return onBoard(drawn ? `${artUse(k)}/${spot.element.id}` : cellId(k));
}

const shown = (name: string) => name.replaceAll('.', '-');

const kindOfItem = (page: Page, item: Item | undefined) => {
  if (page.id === 'icons') return 'icon';
  if (isDrawn(page.id)) return 'drawing';
  if (!item) return 'page';
  return item.motion ? 'motion' : 'token';
};

/** An item, or an element of its drawing, wherever it is drawn: not the page around them, nor a
    motion's Play. */
export const ON_ITEM = /^bd[as](\d+)(x\d+)?(\/|$)/;

/** The item a place on the board is in: its index, and the element of its drawing that was meant. */
function placeOn(id: string) {
  const [, inner] = id.split('/');
  const found = ON_ITEM.exec(id);
  return { k: found ? Number(found[1]) : -1, inner };
}

/** An element of the list the comment box offers: what it is called and what stands beside that. */
export function namedOn(page: Page, anchor: Anchor) {
  const item = page.items[placeOn(anchor.id).k];
  return { name: item ? shown(item.name) : `${page.title} page`, id: kindOfItem(page, item) };
}

/** What a comment can be pinned to from the list: the page, where it takes one, and its items. */
export function choicesOn(page: Page): Anchor[] {
  if (!isDrawn(page.id)) return [onBoard(PAGE_ID), ...page.items.map((_, k) => onBoard(cellId(k)))];
  // The Brand page's colours are commented on where they are a token's: on Colours.
  return page.items.flatMap((item, k) => (page.id !== 'brand' || item.drawing ? [onBoard(cellId(k))] : []));
}

type Said = Pick<DesignCommentRequest, 'element' | 'component' | 'variant' | 'style'>;

/** The component a drawing is of, and which of its kinds. */
export function drawingOf(page: Page, item: Item): NonNullable<Item['drawing']> {
  return page.id === 'icons' ? { component: ICON, kind: item.name } : (item.drawing ?? { component: item.name });
}

/** A drawing: a comment on the element of its component's file. */
function onDrawing(design: Design, page: Page, item: Item, hit: Hit): Said {
  const { component, kind } = drawingOf(page, item);
  const file = `components/${component}.html`;
  const { inner } = placeOn(hit.id);
  const root = templateRoot(design, component)?.getAttribute('data-id') ?? '';
  const id = inner !== undefined && elementIn(design, { file, id: inner }) ? inner : root;
  return {
    component,
    ...(kind !== undefined && { variant: `kind=${kind}` }),
    element: { file, id, fx: hit.fx, fy: hit.fy },
  };
}

/** What a new comment pressed or chosen there is on. */
export function saidOn(design: Design, page: Page, hit: Hit): Said {
  const item = page.items[placeOn(hit.id).k];
  const { fx, fy } = hit;
  if (isDrawn(page.id)) return onDrawing(design, page, item ?? (page.items[0] as Item), hit);
  // A token is in tokens.json; a motion, and the Motion page, in styles/motion.css.
  const motion = item ? item.motion !== undefined : page.id === 'motion' && design.motion !== '';
  return {
    element: { file: motion ? 'styles/motion.css' : 'tokens.json', id: 'style', fx, fy },
    style: { page: page.id, ...(item && { name: item.name }) },
  };
}

/** "On the color-accent token", "On the Colours page". */
export function styleSaid(design: Design, { page, name }: NonNullable<DesignComment['style']>): string {
  const title = namedPages(design).find((p) => p.id === page)?.title ?? page;
  if (name === undefined) return `On the ${title} page`;
  return `On the ${shown(name)} ${name.includes('.') ? 'token' : 'motion'}`;
}

/** "color-accent token" and the like, for a pin's label. */
export function subjectOn(design: Design, page: Page, comment: DesignComment): string {
  if (comment.style) return styleSaid(design, comment.style);
  const item = page.items[itemOf(page, comment)];
  return item ? `On the ${shown(item.name)} ${kindOfItem(page, item)}` : `On the ${page.title} page`;
}
