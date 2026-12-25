import { ApproveDialog } from '../../components/ApproveDialog.js';
import { CommentsPanel } from './CommentsPanel.js';
import { Composer, type Pin } from './Composer.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { PinLayer } from './PinLayer.js';
import { SaveStatus } from './ReviewWork.js';
import type { Commenting } from './useCommenting.js';
import type { CommentLinks } from './useCommentLinks.js';

/** Pins of the shot's comments over the screenshot, and, with `place`, the click that pins a new
    one (never for a Viewer). Shown once the review has loaded, since nothing can be written before.
    The pin of a comment opened from a link (`linked`) pulses once. */
export function ShotPins(props: {
  work: Commenting;
  shot: Shot | undefined;
  place?: boolean;
  linked?: string | undefined;
  onShow?: ((id: string) => void) | undefined;
}) {
  const { work, shot, place = true, linked, onShow } = props;
  if (!shot || !work.ready) return null;
  const pins = work.entry.comments
    .map((comment, i) => ({ n: i + 1, comment }))
    .filter(({ comment }) => comment.shot === shot.id && comment.pin);
  return (
    <PinLayer
      shot={shot}
      pins={pins}
      draft={work.composer?.pin}
      linked={linked}
      onShow={onShow}
      place={place && !work.readOnly}
      placing={work.placing}
      onPoint={(pin: Pin | undefined) => {
        work.placing.cancel();
        work.compose(pin);
      }}
    />
  );
}

/** What opens on demand over the screenshot: the comments panel, the comment popover, the
    approval check, and the save results. */
export function ReviewOverlays(props: {
  model: ReviewModel;
  work: Commenting;
  links: CommentLinks;
  item: Case | undefined;
  shot: Shot | undefined;
  commentsOpen: boolean;
  onCloseComments: () => void;
  onShot: (shot: Shot) => void;
}) {
  const { model, work, links, item, shot, commentsOpen, onCloseComments, onShot } = props;
  return (
    <>
      {commentsOpen && item && (
        <CommentsPanel
          model={model}
          item={item}
          entry={work.entry}
          status={work.status}
          you={work.you}
          people={work.people}
          shot={shot}
          saving={work.saver.saving}
          readOnly={work.readOnly}
          onNew={() => work.compose()}
          onClose={onCloseComments}
          onMove={work.move}
          onRewrite={work.rewrite}
          onRemove={work.remove}
          onShowShot={onShot}
          links={links}
        />
      )}
      {work.composer && (
        <Composer
          key={work.composer.shot}
          pin={work.composer.pin}
          saving={work.saver.saving}
          onClearPin={() => work.setPin(undefined)}
          placing={work.placing.point !== undefined}
          canPlace={work.placing.canPlace}
          onPlace={work.placing.start}
          onSend={work.send}
          onClose={work.closeComposer}
        />
      )}
      {work.confirming && (
        <ApproveDialog
          open={work.open}
          onApprove={() => work.approve(true)}
          onCancel={work.cancelApprove}
          returnFocus={() => document.querySelector<HTMLElement>('.rv-loop .is-approve')}
        />
      )}
      <SaveStatus work={work} links={links} />
    </>
  );
}
