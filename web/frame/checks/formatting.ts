/* Text a program left behind: a value that was never formatted, or a placeholder never filled. */
import { shownElements, type Problem } from './problem.js';

const LEFT_BEHIND = /\bNaN\b|\bundefined\b|\bnull\b|\[object \w+\]|\bInfinity\b|Invalid Date|\{\{[^{}]*\}\}/;

/** The element's own text, or what a field holds; code samples may say anything. */
function textsOf(el: Element): string[] {
  if (el.closest('code, pre, kbd, samp')) return [];
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return [el.value];
  return [...el.childNodes].flatMap((n) => (n instanceof Text ? [n.data] : []));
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
