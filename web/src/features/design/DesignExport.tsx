/* Export comments for a design's Review: the dialog and its key (`e`). It lists what the panel on
   view lists from: the design's comments, or those of the variant in focus. */
import { ExportDialog } from '../review/export/ExportDialog.js';
import { DESIGN_WORDS, VARIANT_WORDS } from '../review/export/words.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { stateName, titleOf } from './model.js';
import type { Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

/** "Inbox · default", "Button component", "Colours page". */
function caseName(key: string): string {
  const [kind = '', name] = key.split(':');
  if (name !== undefined) return `${titleOf(name)} ${kind === 'component' ? 'component' : 'page'}`;
  const [screen = '', state = ''] = key.split('.');
  return `${titleOf(screen)} · ${stateName(state)}`;
}

const names = { version: (revision: { label: string }) => revision.label, case: caseName };

export function DesignExport({ workspace, reviewing }: { workspace: ReadyWorkspace; reviewing: Reviewing }) {
  const { exportOpen, openExport, exportDialog } = reviewing.exporting;
  useReviewKeys(exportOpen ? {} : { e: openExport });
  if (!exportOpen) return null;
  const direction = workspace.direction?.id;
  // A variant's comments are read at its head.
  const of = direction === undefined ? { version: workspace.version.id } : { version: 'head', direction: direction };
  const words = direction === undefined ? DESIGN_WORDS : VARIANT_WORDS;
  return <ExportDialog project={workspace.project} {...{ of, words, names }} {...exportDialog} />;
}
