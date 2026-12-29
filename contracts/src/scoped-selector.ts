/* Narrows a selector list to some elements: `:where(…)` goes on the last compound of each part,
   before its pseudo-element. The live frame narrows a component's own style with it, and so does the
   component's file an app takes (component-css.ts). That file's bytes are checked against
   repositories' copies, so what this answers for a selector never changes: see there. */

const QUOTE = /["']/;

/** `:before` and its like, written the old way; the browser's own reading writes two colons. */
const OLD_PSEUDO = /^:(before|after|first-line|first-letter)(?![\w-])/i;

const afterString = (text: string, at: number) => {
  let i = at + 1;
  while (i < text.length && text[i] !== text[at]) i += text[i] === '\\' ? 2 : 1;
  return i;
};

/** Each character of a selector list that is outside brackets, strings and escapes. */
export function* topLevel(list: string): Generator<[string, number]> {
  let depth = 0;
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i] as string;
    if (c === '\\') i += 1;
    else if (QUOTE.test(c)) i = afterString(list, i);
    else if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (depth === 0) yield [c, i];
  }
}

const startsPseudo = (list: string, at: number) =>
  list.startsWith('::', at) || OLD_PSEUDO.test(list.slice(at, at + 16));

/** A selector list's parts, and in each where its last compound's pseudo-element starts, else its
    end: the narrowing goes there. */
function cuts(list: string): { from: number; at: number; to: number }[] {
  const out: { from: number; at: number; to: number }[] = [];
  let [from, pseudo] = [0, -1];
  const cut = (to: number) => {
    out.push({ from, at: pseudo < 0 ? to : pseudo, to });
    [from, pseudo] = [to + 1, -1];
  };
  for (const [c, i] of topLevel(list))
    if (c === ',') cut(i);
    else if (' >+~'.includes(c)) pseudo = -1;
    else if (pseudo < 0 && c === ':' && startsPseudo(list, i)) pseudo = i;
  cut(list.length);
  return out;
}

/** The parts of a selector list, as written. */
export const selectorParts = (list: string): string[] => cuts(list).map(({ from, to }) => list.slice(from, to));

/** `:where` adds no weight, so a component's rule weighs what it would without it. */
export const narrowed = (list: string, only: string): string =>
  cuts(list)
    .map(({ from, at, to }) => `${list.slice(from, at)}${only}${list.slice(at, to)}`.trim())
    .join(', ');
