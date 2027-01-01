/* Everything on the page, seen or not: each displayed element with its final styles, its text and its
   picture. Two drawings that look the same (seen.ts) and differ here hide a change: it is covered,
   scrolled away or cut off. Ids, classes and rules that change no element are not in it. */
import { fingerprint } from './hash.js';
import { Boxes } from './seen-boxes.js';
import { readBoxes } from './seen-interactions.js';
import { pictureOf } from './seen-content.js';
import { pseudoOf } from './seen-paint.js';

const PROPERTIES = `
  display position top right bottom left float clear z-index visibility opacity box-sizing
  width height min-width min-height max-width max-height
  margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left
  overflow-x overflow-y
  border-top-width border-right-width border-bottom-width border-left-width
  border-top-style border-right-style border-bottom-style border-left-style
  border-top-color border-right-color border-bottom-color border-left-color
  border-top-left-radius border-top-right-radius border-bottom-right-radius border-bottom-left-radius
  border-image-source border-collapse border-spacing
  outline-style outline-width outline-color outline-offset box-shadow
  background-color background-image background-position background-size background-repeat background-clip
  background-origin
  color font-family font-size font-weight font-style font-stretch font-variant font-feature-settings
  line-height letter-spacing word-spacing text-align text-transform text-indent text-shadow text-overflow
  text-decoration-line text-decoration-color text-decoration-style
  white-space word-break overflow-wrap line-break hyphens vertical-align direction writing-mode
  -webkit-line-clamp -webkit-text-fill-color -webkit-text-stroke-width
  flex-grow flex-shrink flex-basis flex-direction flex-wrap order
  align-items align-self align-content justify-content justify-items justify-self row-gap column-gap
  grid-template-columns grid-template-rows grid-template-areas grid-auto-flow grid-auto-columns grid-auto-rows
  grid-column-start grid-column-end grid-row-start grid-row-end
  transform translate rotate scale transform-origin filter backdrop-filter mix-blend-mode
  clip-path mask-image mask-size object-fit object-position aspect-ratio list-style-type list-style-position
  fill stroke stroke-width table-layout columns content-visibility container-type
`
  .trim()
  .split(/\s+/);

const SKIPPED = new Set(['head', 'script', 'style', 'template', 'noscript']);

function lineOf(el: Element, style: CSSStyleDeclaration, boxes: Boxes): string {
  let line = `<${el.localName}`;
  for (const name of PROPERTIES) line += `|${style.getPropertyValue(name)}`;
  return `${line}|${pictureOf(el, style) ?? ''}${pseudoOf(el, style, boxes.generated.needed(el)).join()}`;
}

export function stylesHash(): string {
  const hash = fingerprint();
  const boxes = new Boxes();
  readBoxes(boxes);
  const walk = (el: Element) => {
    if (SKIPPED.has(el.localName) || boxes.hidden(el)) return;
    const style = getComputedStyle(el);
    if (style.display === 'none') return;
    hash.append(lineOf(el, style, boxes));
    // A drawing's insides are read with its picture.
    if (el.localName === 'svg') return;
    for (const node of el.childNodes)
      if (node instanceof Element) walk(node);
      else if (node instanceof Text && node.data.trim()) hash.append(`t${node.data.trim().replace(/\s+/g, ' ')}`);
    hash.append('>');
  };
  walk(document.documentElement);
  return hash.value();
}
