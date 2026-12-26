/* Components whose templates share a `data-sheet` label are approved together
   (docs/system/designs.md#approving-components-and-pages). */
import { iconComponent, type DesignPartRef } from '@beetle-design/contracts';
import { parseComponent } from './markup.js';
import type { Design } from './model.js';

const templateOf = (design: Design, name: string) => {
  const source = Object.hasOwn(design.components, name) ? design.components[name] : undefined;
  return source === undefined ? null : parseComponent(source).querySelector('template');
};

export interface ApprovedWith {
  /** The components Approve covers: the one on view, or all of its sheet. */
  parts: DesignPartRef[];
  /** The sheet's label, when it has more than one. */
  sheet: string | undefined;
  /** Why this one is approved on a Stylesheet page and not here. */
  none: string | undefined;
}

/** Why it is not approved in Components; undefined when it is. */
function elsewhere(name: string, piece: string | null | undefined): string | undefined {
  if (name === iconComponent) return "Approved on the Stylesheet's Icons page.";
  if (piece === null || piece === undefined) return undefined;
  return piece === 'artwork' ? "Approved on the Stylesheet's Artwork page." : 'A piece is not approved by itself.';
}

const onSheet = (design: Design, sheet: string) =>
  Object.keys(design.components).filter((name) => {
    const found = templateOf(design, name);
    return name !== iconComponent && found?.getAttribute('data-sheet') === sheet && !found.hasAttribute('data-piece');
  });

export function approvedWith(design: Design, name: string): ApprovedWith {
  const template = templateOf(design, name);
  const none = elsewhere(name, template?.getAttribute('data-piece'));
  if (none !== undefined) return { parts: [], sheet: undefined, none };
  const sheet = template?.getAttribute('data-sheet') ?? undefined;
  const members = sheet === undefined ? [name] : onSheet(design, sheet);
  return {
    parts: members.map((member) => ({ kind: 'component', name: member })),
    sheet: members.length > 1 ? sheet : undefined,
    none,
  };
}
