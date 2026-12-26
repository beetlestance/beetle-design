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

/** The component the Icons page shows: it is approved as that page, not as a component. */
export const iconComponent = 'icon';
