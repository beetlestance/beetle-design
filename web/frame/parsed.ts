/* A component's source parsed once, for every use of it and every drawing: each parse makes a
   document that the browser is slow to let go of. It is kept by its text, so a changed component is
   read anew, and only so many are kept. What is answered is shared: take clones from it. */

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

export function parsedOnce(parse: (source: string) => Document): (source: string) => Document {
  const known = new Map<string, Document>();
  return (source) => recall(known, source, () => parse(source));
}

/** For the frame, which reads a component as it is written. */
export const componentDoc = parsedOnce((source) => new DOMParser().parseFromString(source, 'text/html'));
