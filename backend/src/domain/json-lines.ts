/* The line a value of a JSON text starts on, named by its keys: `['states', 'add', 'on', 'close']`.
   For text already known to be JSON. Pure. */

const token = /"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s{}[\]:,"]+/g;

interface Reading {
  text: string;
  /** The keys and places down to where it is, and whether each level is a list. */
  path: (string | number)[];
  lists: boolean[];
  lines: Map<string, number>;
  line: number;
}

function enter({ path, lists }: Reading, list: boolean) {
  lists.push(list);
  path.push(list ? 0 : '');
}

/** A value: an item of a list is noted here, a member at its key. */
function value(at: Reading, word: string, after: number) {
  const list = at.lists.at(-1);
  if (list) at.lines.set(at.path.join('/'), at.line);
  if (word === '{' || word === '[') enter(at, word === '[');
  else if (!list && at.text.slice(after).trimStart().startsWith(':')) {
    at.path[at.path.length - 1] = JSON.parse(word) as string;
    at.lines.set(at.path.join('/'), at.line);
  }
}

function step(at: Reading, word: string, after: number) {
  if (word === ':') return;
  if (word === ',') {
    const last = at.path.at(-1);
    at.path[at.path.length - 1] = at.lists.at(-1) ? (last as number) + 1 : '';
  } else if (word === '}' || word === ']') {
    at.lists.pop();
    at.path.pop();
  } else value(at, word, after);
}

/** By the keys down to each member and item, joined with `/`, its line. */
export function jsonLines(text: string): (keys: readonly (string | number)[]) => number | undefined {
  const at: Reading = { text, path: [], lists: [], lines: new Map(), line: 1 };
  let from = 0;
  for (const found of text.matchAll(token)) {
    for (let i = from; i < found.index; i++) if (text[i] === '\n') at.line += 1;
    from = found.index;
    step(at, found[0], found.index + found[0].length);
  }
  return (keys) => at.lines.get(keys.join('/'));
}
