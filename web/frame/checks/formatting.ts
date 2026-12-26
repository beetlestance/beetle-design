/* Text a program left behind: a value that was never formatted, or a placeholder never filled. */
import { attributesOf } from '../attrs.js';
import { ATTR_PREFIX, textKeyOf } from '@beetle-design/contracts/attributes';
import { shownElements, type Problem } from './problem.js';

const LEFT_BEHIND = /\bNaN\b|\bundefined\b|\bnull\b|\[object \w+\]|\bInfinity\b|Invalid Date|\{\{[^{}]*\}\}/;

/** What `data-attr-*` gave the element for people to read. */
const filled = (el: Element) =>
  attributesOf(el).flatMap((a) =>
    textKeyOf(a.name, a.value) === undefined ? [] : (el.getAttribute(a.name.slice(ATTR_PREFIX.length)) ?? []),
  );

/** The element's own text, or what a field holds; code samples may say anything. */
function textsOf(el: Element): string[] {
  if (el.closest('code, pre, kbd, samp')) return [];
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return [el.value];
  return [...filled(el), ...[...el.childNodes].flatMap((n) => (n instanceof Text ? [n.data] : []))];
}

export function formatting(): Problem[] {
  return shownElements().flatMap((element) =>
    textsOf(element).flatMap((text) => {
      const match = LEFT_BEHIND.exec(text)?.[0];
      if (match === undefined) return [];
      return [
        {
          check: 'Formatting' as const,
          rule: 'unformatted-value',
          severity: 'error' as const,
          element,
          message: `The text shows “${match}”.`,
          found: `“${text.trim()}”`,
        },
      ];
    }),
  );
}
