/* What Inspect reads its parts from: a screen, or the page that draws a component or a part of the
   Stylesheet, which is read as a screen is. The panel and the outlines ask only this. */
import type { ReactNode } from 'react';
import type { PartDetail, PartRef, PartRow } from '../../../frame/parts-protocol.js';
import { componentAt, inspectRows, type Here } from './inspectContent.js';
import type { Design } from './model.js';
import { partName } from './partName.js';
import { UsedBy } from './UsedBy.js';

export interface Subject {
  /** The design the parts are read from. */
  design: Design;
  /** The title of what is on the stage, where every part is. */
  title: string;
  name: (part: PartRef) => string | undefined;
  /** A part in the list of them. */
  label: (part: PartRef) => string;
  rows: (detail: PartDetail) => PartRow[];
  /** The screen and state the parts are on, which say where a press leads. */
  here: Here;
  /** The component that draws the part, and where it is used. */
  uses: (detail: PartDetail) => ReactNode;
}

/** An id as its file has it: without the place on a component's or a Stylesheet page it is in. */
export const shownId = (id: string) => id.replace(/^bd[ka]\d+\//, '');

export function screenSubject(
  design: Design,
  screen: { id: string; title: string; state?: string },
  profile: string,
): Subject {
  const name = (part: PartRef) => partName(design, part, profile, screen.id);
  const here = { screen: screen.id, state: screen.state };
  return {
    design,
    title: screen.title,
    name,
    label: (part) => `${name(part) ?? `el:${shownId(part.id)}`} (el:${shownId(part.id)})`,
    rows: (detail) => inspectRows(design, detail, here),
    here,
    uses: (detail) => {
      const component = componentAt(design, detail)?.name;
      return component && <UsedBy {...{ design, component, profile }} screen={screen.id} />;
    },
  };
}
