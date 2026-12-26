/* A version's markup, read once for one check of it: each file's elements and each screen's
   parts. Kept only while the check runs. Pure. */
import { elementsOf, type Element } from './design-html.js';
import { partsOf, type Files, type Parts } from './handoff-parts.js';

export interface Reading {
  /** The elements of a file's text; they are shared, so not to be changed. */
  parse: (text: string) => Element[];
  parts: (screen: string) => Parts;
}

const once = <V>(make: (key: string) => V) => {
  const known = new Map<string, V>();
  return (key: string): V => {
    const found = known.get(key);
    if (found !== undefined) return found;
    const made = make(key);
    known.set(key, made);
    return made;
  };
};

export function readingOf(files: Files): Reading {
  const parse = once(elementsOf);
  return { parse, parts: once((screen) => partsOf(files, screen, parse)) };
}
