/* What is approved beside screens' states: components, the pages of the Stylesheet section, and
   Play's interactions. */
import type { DesignApprovalsResponse } from './generated/design-approvals-response.js';
import type { DesignReviewResponse } from './generated/design-review-response.js';

type Approved = DesignApprovalsResponse['approvals'][number];

export type DesignPartApproval = Omit<Approved, 'kind'> & { kind: 'component' | 'page' };
/** An interaction's approval as stored: `does` is what it did at its version (where it leads and
    how it moves), so that no old version is read to hold it against a later one. */
export type DesignInteractionApproval = Pick<Approved, 'name' | 'version' | 'decidedAt' | 'decidedBy'> & {
  kind: 'interaction';
  does: string;
};
export type DesignInteractionStand = DesignReviewResponse['interactions'][number];
export type DesignPartStand = DesignReviewResponse['parts'][number];
export type DesignPartRef = DesignReviewResponse['partChanges'][number]['by'][number];

/** The values of `data-piece` that have a Stylesheet page of their own, under that name. A component
    marked with one is on that page, and is no component elsewhere. */
export const drawnPieces = ['brand', 'artwork'] as const;

export type DrawnPiece = (typeof drawnPieces)[number];

/** The design's brand colours: the tokens the Brand page shows beside its drawings. */
export const isBrandColour = (token: string): boolean => token.startsWith('color.brand-');

export const stylesheetPages = [
  'brand',
  'colours',
  'type',
  'spacing',
  'radius',
  'shadow',
  'motion',
  'icons',
  'artwork',
] as const;

export type StylesheetPage = (typeof stylesheetPages)[number];

/** The component the Icons page shows: where it has kinds, it is approved as that page and not as a
    component. */
export const iconComponent = 'icon';

const comments = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g;
const KIND = /\[\s*data-prop-kind\s*=\s*(?:"([\w-]+)"|'([\w-]+)'|([\w-]+))\s*(?:[is]\s*)?\]/g;

/** The icons: every kind `components/icon.html` names in `data-kind`, then those it selects with
    `[data-prop-kind="…"]`, each in the order first written. `named` is what the elements of its
    template say in `data-kind`, in order; the caller reads them with its own parser. */
export function iconKinds(source: string, named: readonly string[]): string[] {
  const marked = named.flatMap((only) => only.split(/\s+/).filter(Boolean));
  const selected = [...source.replace(comments, ' ').matchAll(KIND)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
  return [...new Set([...marked, ...selected])];
}
