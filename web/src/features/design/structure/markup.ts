/* A design's markup read with the line of each element, which a parsed page does not keep. The
   saved files are well shaped (docs/system/designs.md#checks): every element is closed in order. */

export interface Node {
  tag: string;
  attrs: ReadonlyMap<string, string>;
  classes: readonly string[];
  line: number;
  parent: Node | undefined;
  children: Node[];
  /** Its own words, not its children's. */
  text: string;
}

export interface Style {
  css: string;
  /** The line its first character is on. */
  line: number;
}

export interface Markup {
  nodes: Node[];
  styles: Style[];
}

const TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<style\b[^>]*>([\s\S]*?)<\/style\s*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
const ATTRIBUTE = /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

const attributesOf = (text: string): Map<string, string> =>
  new Map(
    [...text.replace(/\/\s*$/, '').matchAll(ATTRIBUTE)].map(([, name = '', a, b, c]) => [
      name.toLowerCase(),
      a ?? b ?? c ?? '',
    ]),
  );

/** Counts lines as the text is read from start to end. */
export function lineCounter(text: string, first = 1) {
  let [at, line] = [0, first];
  return (index: number) => {
    for (; at < index; at += 1) if (text.charCodeAt(at) === 10) line += 1;
    return line;
  };
}

function nodeOf(tag: string, attrs: Map<string, string>, line: number, parent: Node | undefined): Node {
  const classes = (attrs.get('class') ?? '').split(/\s+/).filter(Boolean);
  const node: Node = { tag, attrs, classes, line, parent, children: [], text: '' };
  parent?.children.push(node);
  return node;
}

export function readMarkup(html: string): Markup {
  const out: Markup = { nodes: [], styles: [] };
  const lineAt = lineCounter(html);
  let open: Node | undefined;
  let from = 0;
  for (const found of html.matchAll(TOKEN)) {
    const [all, css, closes, name, rest = ''] = found;
    if (open) open.text += html.slice(from, found.index);
    from = found.index + all.length;
    if (css !== undefined) out.styles.push({ css, line: lineAt(found.index + all.indexOf('>') + 1) });
    // A comment, or a style read above.
    if (name === undefined) continue;
    if (closes) {
      open = open?.parent;
      continue;
    }
    const node = nodeOf(name.toLowerCase(), attributesOf(rest), lineAt(found.index), open);
    out.nodes.push(node);
    if (!VOID.test(node.tag) && !/\/\s*$/.test(rest)) open = node;
  }
  return out;
}
