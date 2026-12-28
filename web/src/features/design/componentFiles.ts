/* Where in a design's files an element is, for Checks to show it. */

export type FileRef = { screen: string } | { component: string };

/** An element as written, to look at it. */
export interface Spot {
  file: FileRef;
  id: string;
  /** The states it shows in, null when in all of them. */
  states: string[] | null;
  /** "div.name". */
  label: string;
}

/** Stands in Checks' list for what is on no screen; no screen can have the name. */
export const COMPONENTS_ROW = '@components';
