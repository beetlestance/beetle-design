/* Every parse of a design's markup, and a component's source parsed once, for every use of it and
   every drawing. What is answered is shared: take clones from it. */

/** Well above the components one design has. */
const MOST = 1000;
const templates = new Map<string, HTMLElement>();
let current: Record<string, string> | undefined;

/** A recycled thumbnail should keep no detached template from a previous
    screen unless the new screen uses the same component source. */
export function keepFor({ still, components }: { still?: boolean; components: Record<string, string> }) {
  if (current === components) return;
  current = still ? components : undefined;
  if (!still || !templates.size) return;
  const needed = new Set(Object.values(components));
  for (const source of templates.keys()) if (!needed.has(source)) templates.delete(source);
}

/** The markup last expanded for each version of the components. */
const last = new WeakMap<Record<string, string>, { screen: string; path: string }>();

/** Whether this markup was also the one expanded last, and notes it. Keeping the expanded page costs
    a copy of it, which only a page drawn again gets back: most states have markup of their own. */
export function drawnBefore(page: { components: Record<string, string>; screen: string; screenPath: string }) {
  const { components, screen, screenPath } = page;
  const was = last.get(components);
  last.set(components, { screen, path: screenPath });
  return was?.screen === screen && was.path === screenPath;
}

/** The value of `key`, made if it is not kept; the last one read is the last one dropped. */
function recall<V>(known: Map<string, V>, key: string, make: () => V): V {
  const found = known.get(key) ?? make();
  known.delete(key);
  known.set(key, found);
  while (known.size > MOST) known.delete(known.keys().next().value as string);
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
export const componentBody = (source: string) => recall(templates, source, () => parseBody(source));
