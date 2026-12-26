/* What is approved beside screens' states: components, and the pages of the Stylesheet section. */
import type { DesignApprovalsResponse } from './generated/design-approvals-response.js';
import type { DesignReviewResponse } from './generated/design-review-response.js';

export type DesignPartApproval = DesignApprovalsResponse['approvals'][number];
export type DesignPartStand = DesignReviewResponse['parts'][number];
export type DesignPartRef = DesignReviewResponse['partChanges'][number]['by'][number];

export const stylesheetPages = [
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
