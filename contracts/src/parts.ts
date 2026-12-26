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

/** The icons: every kind `components/icon.html` selects with `[data-prop-kind="…"]`, in the order
    first written. */
export function iconKinds(source: string): string[] {
  const found = [...source.replace(comments, ' ').matchAll(KIND)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
  return [...new Set(found)];
}

const GROUPS: Record<string, StylesheetPage> = {
  color: 'colours',
  font: 'type',
  text: 'type',
  type: 'type',
  space: 'spacing',
  spacing: 'spacing',
  radius: 'radius',
  shadow: 'shadow',
  motion: 'motion',
};

/** The page a token is on, by the first word of its name; some are on none. */
export function pageOfToken(name: string): StylesheetPage | undefined {
  const group = name.split('.')[0] ?? '';
  return Object.hasOwn(GROUPS, group) ? GROUPS[group] : undefined;
}
