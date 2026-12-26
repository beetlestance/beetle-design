/* A component's source parsed once, for every use of it and every drawing: each parse makes a
   document that the browser is slow to let go of. It is kept by its text, so a changed component is
   read anew, and only so many are kept. What is answered is shared: take clones from it. */

/** Well above the components one design has. */
const MOST = 1000;

export function parsedOnce(parse: (source: string) => Document): (source: string) => Document {
  const known = new Map<string, Document>();
  return (source) => {
    const found = known.get(source) ?? parse(source);
    // The last one read is the last one dropped.
    known.delete(source);
    known.set(source, found);
    if (known.size > MOST) known.delete(known.keys().next().value as string);
    return found;
  };
}

/** For the frame, which reads a component as it is written. */
export const componentDoc = parsedOnce((source) => new DOMParser().parseFromString(source, 'text/html'));
