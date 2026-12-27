import { ApproveDialog } from '../../components/ApproveDialog.js';
import { useResolvedPin } from '../../components/resolved.js';
import { CommentsPanel, NoCommentsPanel } from './CommentsPanel.js';
import { Composer, type Pin, type Unsent } from './Composer.js';
import { FindingsPanel } from './FindingsPanel.js';
import { GonePanel } from './GonePanel.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { PinLayer } from './PinLayer.js';
import { SaveStatus } from './ReviewWork.js';
import type { DesignBeside } from './CommentsPanel.js';
import type { ApprovingWork } from './against/useApproveBoth.js';
import type { Commenting } from './useCommenting.js';
import type { CommentLinks } from './useCommentLinks.js';
import type { Panel } from './useLayers.js';

/** Pins of the shot's comments over the screenshot, and, with `place`, the click that pins a new
    one (never for a Viewer). Shown once the review has loaded, since nothing can be written before.
    The pin of a comment opened from a link (`linked`) pulses once. */
export function ShotPins(props: {
  work: Commenting;
  shot: Shot | undefined;
  place?: boolean;
  linked?: string | undefined;
  onShow?: ((id: string) => void) | undefined;
  /** A Viewer's click is taken too, to say why it pins nothing. */
  asks?: boolean;
  /** Before a click pins a comment. */
  onPlace?: (() => void) | undefined;
}) {
  const { work, shot, place = true, linked, onShow } = props;
  const pinned = useResolvedPin();
  if (!shot || !work.ready) return null;
  const pins = work.entry.comments
    .map((comment, i) => ({ n: i + 1, comment }))
    .filter(({ comment }) => comment.shot === shot.id && comment.pin)
    .filter(({ comment }) => comment.status !== 'resolved' || pinned(comment.id));
  return (
    <PinLayer
      shot={shot}
      pins={pins}
      draft={work.composer?.pin}
      linked={linked}
      onShow={onShow}
      place={place && (props.asks === true || !work.readOnly)}
      placing={work.placing}
      onPoint={(pin: Pin | undefined) => {
        work.placing.cancel();
        if (!work.readOnly) props.onPlace?.();
        work.compose(pin);
      }}
    />
  );
}

interface PanelProps {
  model: ReviewModel;
  work: ApprovingWork;
  links: CommentLinks;
  item: Case | undefined;
  /** The state on view has no case. */
  absent: boolean;
  /** The case's name with its screen's. */
  title: string;
  shot: Shot | undefined;
  panel: Panel | undefined;
  onPanel: (panel: Panel | undefined) => void;
  onShot: (shot: Shot) => void;
  /** The finding the link names, and showing one on its screenshot. */
  finding: string | undefined;
  onFinding: (shot: Shot, key: string) => void;
  /** While comparing with the design: the text a comment takes to the other picture. */
  unsent?: Unsent | undefined;
  /** While comparing with the design: its comments on the state. */
  design: DesignBeside | undefined;
  onExport: () => void;
}

/** The review could not be read, and there is none from before. */
const isUnread = ({ review }: Commenting) => review.isError && !review.data;

/** The right panel: the case's comments or findings, or the comments on screens that are gone. */
function RightPanel(props: PanelProps) {
  const { model, work, links, item, title, shot, panel, onPanel, onShot, finding, onFinding, onExport, design } = props;
  const onClose = () => onPanel(undefined);
  if (panel === 'gone') return <GonePanel {...{ model, work, links, onClose }} />;
  if (panel === 'comments' && props.absent) return <NoCommentsPanel {...{ title, design, onExport, onClose }} />;
  if (!panel || !item) return null;
  if (panel === 'findings')
    return (
      <FindingsPanel
        {...{ model, item, title, onClose }}
        comments={work.entry.comments.filter((c) => c.status !== 'resolved').length + (design?.count.left ?? 0)}
        selected={finding}
        onComments={() => onPanel('comments')}
        onShow={onFinding}
      />
    );
  return (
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
      design={design}
      onRetry={isUnread(work) ? () => void work.review.refetch() : undefined}
      onFindings={() => onPanel('findings')}
      onExport={onExport}
      onClose={onClose}
      onMove={work.move}
      onReply={work.reply}
      onRewrite={work.rewrite}
      onReword={work.reword}
      onRemove={work.remove}
      onShowShot={onShot}
      links={links}
    />
  );
}

/** What opens over and beside the screenshot: the right panel, the comment popover, the approval
    check, and the save results. */
export function ReviewOverlays(props: PanelProps) {
  const { work, links } = props;
  return (
    <>
      <RightPanel {...props} />
      {work.composer && (
        <Composer
          key={work.composer.shot}
          pin={work.composer.pin}
          saving={work.saver.saving}
          placing={work.placing.point !== undefined}
          canPlace={work.placing.canPlace}
          onPlace={work.placing.start}
          onSend={work.send}
          onClose={work.closeComposer}
          kept={props.unsent}
        />
      )}
      {work.confirming && (
        <ApproveDialog
          open={work.asked}
          onApprove={() => work.approve(true)}
          onCancel={work.cancelApprove}
          returnFocus={() => document.querySelector<HTMLElement>('.ap-foot .is-approve')}
        />
      )}
      <SaveStatus
        work={work}
        links={links}
        unread={props.panel === 'comments' && props.item !== undefined && isUnread(work)}
      />
    </>
  );
}
