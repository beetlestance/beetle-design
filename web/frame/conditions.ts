/* Ways of looking at a drawn page: larger text, and right to left. Only the text grows, as
   with a browser's text-only zoom: sizes of boxes stay. Every browser does it the same way, for
   sizes given in any unit or token, and it is undone exactly. */
import type { Condition } from './protocol.js';

type Undo = () => void;

/** An element's `style` attribute as it was, to put back. */
function keep(el: Element): Undo {
  const was = el.getAttribute('style');
  return () => {
    // Written first: the browser may not yet have made the attribute of what the script set, and
    // then removing it leaves an empty one behind.
    el.setAttribute('style', was ?? '');
    if (was === null) el.removeAttribute('style');
  };
}

/** Changes sizes without the page's transitions starting on them. */
function atOnce(change: () => void) {
  const style = document.createElement('style');
  style.textContent = '*, *::before, *::after { transition: none !important }';
  document.head.append(style);
  change();
  void getComputedStyle(document.body).fontSize;
  style.remove();
}

const scaled = (size: string, by: number) => `${parseFloat(size) * by}px`;

/** `::before` and `::after` with a size of their own do not follow their element's. */
function partRules(elements: HTMLElement[], sizes: string[], by: number): { css: string; marked: Element[] } {
  const marked: Element[] = [];
  const css = elements.flatMap((el, i) =>
    ['::before', '::after'].flatMap((part) => {
      const style = getComputedStyle(el, part);
      if (/^(none|normal)$/.test(style.content) || style.fontSize === sizes[i]) return [];
      el.setAttribute('data-bd-text', String(i));
      marked.push(el);
      return [`[data-bd-text="${i}"]${part} { font-size: ${scaled(style.fontSize, by)} !important }`];
    }),
  );
  return { css: css.join('\n'), marked };
}

/** Every computed size is read first, then enlarged, so a size in `em` is not enlarged twice. */
function largeText(by: number): Undo {
  const elements = [document.body, ...document.body.querySelectorAll('*')].filter((el) => el instanceof HTMLElement);
  const was = elements.map((el) => {
    const { fontSize, lineHeight } = getComputedStyle(el);
    return { fontSize, lineHeight };
  });
  const parts = partRules(
    elements,
    was.map((w) => w.fontSize),
    by,
  );
  const undo = elements.map(keep);
  const sheet = document.createElement('style');
  sheet.textContent = parts.css;
  atOnce(() => {
    elements.forEach((el, i) => el.style.setProperty('font-size', scaled(was[i]?.fontSize ?? '', by), 'important'));
    // One given as a number or in `em` has grown with the text; one in `px` or `rem` has not.
    elements.forEach((el, i) => {
      const line = was[i]?.lineHeight ?? 'normal';
      if (line !== 'normal' && getComputedStyle(el).lineHeight === line)
        el.style.setProperty('line-height', scaled(line, by), 'important');
    });
    document.head.append(sheet);
  });
  return () =>
    atOnce(() => {
      sheet.remove();
      for (const el of parts.marked) el.removeAttribute('data-bd-text');
      for (const back of undo) back();
    });
}

function rightToLeft(): Undo {
  const root = document.documentElement;
  const was = root.getAttribute('dir');
  root.setAttribute('dir', 'rtl');
  return () => (was === null ? root.removeAttribute('dir') : root.setAttribute('dir', was));
}

const APPLY: Record<Condition, () => Undo> = {
  rtl: rightToLeft,
  text130: () => largeText(1.3),
  text150: () => largeText(1.5),
  text200: () => largeText(2),
};

let applied: { list: readonly Condition[]; width: number; undo: Undo[] } | undefined;

/** Puts the page back as it was drawn. */
export function clearConditions() {
  for (const undo of applied?.undo.reverse() ?? []) undo();
  applied = undefined;
}

export function applyConditions(list: readonly Condition[] = []) {
  clearConditions();
  if (list.length === 0) return;
  // Direction first: a style may give it other sizes.
  const order = (Object.keys(APPLY) as Condition[]).filter((c) => list.includes(c));
  applied = { list, width: window.innerWidth, undo: order.map((c) => APPLY[c]()) };
}

/** Another width can give the text other sizes, so they are enlarged again from those. */
export function refreshConditions() {
  if (applied && applied.width !== window.innerWidth) applyConditions(applied.list);
}
