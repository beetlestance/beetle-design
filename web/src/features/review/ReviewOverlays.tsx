import { ApproveDialog } from '../../components/ApproveDialog.js';
import { useResolvedPin } from '../../components/resolved.js';
import type { Actions } from './CommentItem.js';
import { CommentsPanel, NoCommentsPanel, ScreenCommentsPanel } from './CommentsPanel.js';
import { Composer, type Pin, type Unsent } from './Composer.js';
import { FindingsPanel, ScreenFindingsPanel } from './FindingsPanel.js';
import { GonePanel } from './GonePanel.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { PinLayer } from './PinLayer.js';
import { SaveStatus } from './ReviewWork.js';
import type { DesignBeside } from './CommentsPanel.js';
import type { ApprovingWork } from './against/useApproveBoth.js';
import type { Commenting } from './useCommenting.js';
import type { CommentLinks } from './useCommentLinks.js';
import type { Panel } from './useLayers.js';
import type { Scope, WholeScreen } from './useScreenScope.js';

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
  /** A capture beside the one on screen: it shows no draft, and a click on it takes the comment. */
  other?: boolean;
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
      draft={props.other ? undefined : work.composer?.pin}
      linked={linked}
      onShow={onShow}
      place={place && (props.asks === true || !work.readOnly)}
      placing={props.other ? undefined : work.placing}
      onPoint={(pin: Pin | undefined) => {
        work.placing.cancel();
        if (!work.readOnly) props.onPlace?.();
        work.compose(pin, shot);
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
  /** Screen or State, and Approve for the screen. */
  scope: Scope;
}

/** The review could not be read, and there is none from before. */
const isUnread = ({ review }: Commenting) => review.isError && !review.data;

/** What is done with a comment of one case, whether or not it is the one on view. */
function actionsOf({ work, links, onShot }: PanelProps, caseId: string): Actions {
  return {
    you: work.you,
    saving: work.saver.saving,
    readOnly: work.readOnly,
    onMove: (comment, to, reason) => work.move(comment, to, reason, caseId),
    onReply: (comment, text) => work.reply(comment, text, caseId),
    onRewrite: (comment, text) => work.rewrite(comment, text, caseId),
    onReword: (comment, reply, text) => work.reword(comment, reply, text, caseId),
    onRemove: (comment) => work.remove(comment, caseId),
    onShowShot: onShot,
    links: { ...links, copy: (comment) => links.copy(comment, caseId) },
  };
}

const unreadOf = ({ work }: PanelProps) => ({
  onRetry: isUnread(work) ? () => void work.review.refetch() : undefined,
  why: work.review.error?.message,
});

/** The right panel about the whole screen. */
function ScreenPanels(props: PanelProps & { whole: WholeScreen }) {
  const { model, work, item, shot, panel, onPanel, finding, onFinding, onExport, design, whole } = props;
  const scope = props.scope.tabs;
  const onClose = () => onPanel(undefined);
  if (panel === 'findings')
    return (
      <ScreenFindingsPanel
        {...{ model, whole, scope, onClose }}
        comments={whole.counts.comments + (design?.count.left ?? 0)}
        selected={finding}
        onComments={() => onPanel('comments')}
        onShow={onFinding}
      />
    );
  return (
    <ScreenCommentsPanel
      {...{ model, whole, shot, design, scope, onExport, onClose }}
      people={work.people}
      caseId={item?.id ?? ''}
      actionsOf={(caseId) => actionsOf(props, caseId)}
      {...unreadOf(props)}
      onFindings={() => onPanel('findings')}
    />
  );
}

/** The right panel: the case's or the screen's comments or findings, or the comments on screens
    that are gone. */
function RightPanel(props: PanelProps) {
  const { model, work, links, item, title, shot, panel, onPanel, finding, onFinding, onExport, design } = props;
  const onClose = () => onPanel(undefined);
  if (panel === 'gone') return <GonePanel {...{ model, work, links, onClose }} />;
  if (!panel) return null;
  const { whole, tabs: scope } = props.scope;
  if (whole) return <ScreenPanels {...props} whole={whole} />;
  if (panel === 'comments' && props.absent) return <NoCommentsPanel {...{ title, design, scope, onExport, onClose }} />;
  if (!item) return null;
  if (panel === 'findings')
    return (
      <FindingsPanel
        {...{ model, item, title, scope, onClose }}
        comments={work.entry.comments.filter((c) => c.status !== 'resolved').length + (design?.count.left ?? 0)}
        selected={finding}
        onComments={() => onPanel('comments')}
        onShow={onFinding}
      />
    );
  return (
    <CommentsPanel
      {...actionsOf(props, item.id)}
      model={model}
      item={item}
      entry={work.entry}
      status={work.status}
      people={work.people}
      shot={shot}
      design={design}
      scope={scope}
      {...unreadOf(props)}
      onFindings={() => onPanel('findings')}
      onExport={onExport}
      onClose={onClose}
    />
  );
}

/** What opens over and beside the screenshot: the right panel, the comment popover, the approval
    check, and the save results. */
export function ReviewOverlays(props: PanelProps) {
  const { work, links, scope } = props;
  const returnFocus = () => document.querySelector<HTMLElement>('.ap-foot .is-approve');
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
          returnFocus={returnFocus}
        />
      )}
      {scope.confirm.asking && (
        <ApproveDialog
          open={scope.confirm.open}
          settles={scope.confirm.settles}
          onApprove={scope.confirm.save}
          onCancel={scope.confirm.cancel}
          returnFocus={returnFocus}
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
