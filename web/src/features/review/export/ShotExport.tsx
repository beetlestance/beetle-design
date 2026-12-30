/* Export comments for the screenshots, with the names the review uses: "v2" for a revision,
   "Inbox · default" for a case. */
import type { ReviewModel } from '../model.js';
import { useRevisionName } from '../revisions.js';
import { unitsOf, useScreenGroups } from '../screens.js';
import { ExportDialog, type ExportDialogProps } from './ExportDialog.js';
import { SHOT_WORDS } from './words.js';

type Props = Pick<ExportDialogProps, 'project' | 'onClose' | 'returnFocus'> & { model: ReviewModel };

export function ShotExport({ model, ...props }: Props) {
  const version = useRevisionName(model.project.id);
  const units = unitsOf(useScreenGroups(model));
  const names = {
    version: (revision: { id: string; label: string }) => version(revision.id, revision.label),
    case: (id: string) => units.find((u) => u.item?.id === id)?.name ?? id,
  };
  return <ExportDialog {...props} of={{ revision: model.revision.id }} words={SHOT_WORDS} names={names} />;
}
