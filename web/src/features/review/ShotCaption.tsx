/* The caption of a screenshot on its own, in the words of the live design's: its screen and state,
   skin and size, then the revision it was captured in. */
import { PageCaption, sizeSaid } from '../../components/PageCaption.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { useRevisionName } from './revisions.js';
import { unitsOf, useScreenGroups } from './screens.js';
import { labelOf } from './selection.js';

export function ShotCaption(props: { model: ReviewModel; item: Case; shot: Shot; note?: string | undefined }) {
  const { model, item, shot, note } = props;
  const unit = unitsOf(useScreenGroups(model)).find((u) => u.item?.id === item.id);
  const revision = useRevisionName(model.project.id)(model.revision.id, model.revision.label);
  const viewport = model.viewports.find((v) => v.id === shot.viewport);
  const what = [
    unit?.name ?? item.title,
    labelOf(model.skins, shot.skin),
    viewport ? sizeSaid(viewport.label, viewport.width) : shot.viewport,
    shot.variant,
  ];
  return (
    <PageCaption
      what={what.filter(Boolean).join(' · ')}
      note={note && <span className="dim">{note}</span>}
      from={`Captured · ${revision}`}
    />
  );
}
