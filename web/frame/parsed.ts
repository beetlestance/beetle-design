/* Every parse of a design's markup, and a component's source parsed once, for every use of it and
   every drawing. What is answered is shared: take clones from it. */

/** Well above the components one design has. */
const MOST = 1000;
/** A thumbnail's frame lives long and draws one screen after another, so it keeps about one
    screen's worth. */
const FEW = 48;

let most = MOST;

/** What the frame's next drawing needs kept: never less than it uses, so nothing is read twice. */
export function keepFor({ still, components }: { still?: boolean; components: Record<string, string> }) {
  most = still ? Math.max(FEW, Object.keys(components).length) : MOST;
}

/** The value of `key`, made if it is not kept; the last one read is the last one dropped. */
export function recall<V>(known: Map<string, V>, key: string, make: () => V): V {
  const found = known.get(key) ?? make();
  known.delete(key);
  known.set(key, found);
  while (known.size > most) known.delete(known.keys().next().value as string);
  return found;
}

let inert: Document | undefined;

/** Parses as a page's body is parsed, into an element of a document that has no window: nothing in
    it runs or loads. All parses share that one document, since a document of its own for each (and
    another for its templates) is let go of only slowly. It is in quirks mode, as `DOMParser` reads
    markup without a doctype. */
export function parseBody(html: string): HTMLElement {
  inert ??= new DOMParser().parseFromString('', 'text/html');
  const body = inert.createElement('body');
  body.innerHTML = html;
  return body;
}

export function parsedOnce(parse: (source: string) => HTMLElement): (source: string) => HTMLElement {
  const known = new Map<string, HTMLElement>();
  return (source) => recall(known, source, () => parse(source));
}

/** For the frame, which reads a component as it is written. */
export const componentBody = parsedOnce(parseBody);
