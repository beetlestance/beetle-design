/* The page of a component with a sample, as the checks have it: a screen of one state under a name no
   screen of a design can take, added to a copy of the design that only the checks see. Pure data,
   so that the renderer can be handed it; sampleBoards.ts draws the pages, in a browser. */
import type { Design, ScreenDef } from './model.js';

export interface Board {
  component: string;
  screen: ScreenDef;
  html: string;
  fixture: Record<string, unknown>;
  /** What the content the page reads is read as, beside the design's own keys. */
  schema: Record<string, unknown>;
  /** The name of each kind drawn, in the order of the page's `bdk<n>` uses; empty for a lone one. */
  kinds: string[];
}

const MARK = '~';
export const boardId = (component: string) => `${MARK}${component}`;
export const isBoard = (screen: string) => screen.startsWith(MARK);
export const boardComponent = (screen: string) => screen.slice(MARK.length);

const propertiesOf = (schema: unknown): Record<string, unknown> =>
  (schema as { properties?: Record<string, unknown> } | undefined)?.properties ?? {};

/** The design with these pages as its only screens: what is checked of them is kept and named as a
    screen's is, and nothing else sees them. */
export function withBoards(design: Design, boards: readonly Board[]): Design {
  const properties = Object.assign({ ...propertiesOf(design.schema) }, ...boards.map((b) => propertiesOf(b.schema)));
  // Its screens are pages of one file each: none is read from a folder.
  const rest = { ...design };
  delete rest.folders;
  return {
    ...rest,
    screens: boards.map((b) => b.screen),
    html: Object.fromEntries(boards.map((b) => [b.screen.id, b.html])),
    schema: { ...design.schema, properties },
    boards: Object.fromEntries(boards.map((b) => [b.screen.id, b])),
  };
}

/** The kind of its page an element is in, by the address of the use that draws it. */
export const kindAt = (id: string): number | undefined => {
  const found = /^bdk(\d+)(?:\/|$)/.exec(id);
  return found ? Number(found[1]) : undefined;
};
