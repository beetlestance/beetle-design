/* One comment of a design: what it says and where it is, with what its reader may do about it. Its
   author edits, deletes or resolves it while it is open; a fixed one is resolved or reopened; any
   unresolved one is replied to. */
import { useEffect, useId, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { onAScreen, type DesignComment } from '@beetle-design/contracts';
import { useProjectRole } from '../../app/account.js';
import { personOf } from '../../app/people.js';
import { Who } from '../../components/Avatar.js';
import { cutTip } from '../../components/HoverLabel.js';
import { CommentEdit, OwnActions } from '../../components/OwnComment.js';
import { PartName } from '../../components/PartName.js';
import { CommentAnswers, ReplyButton, useAnswering, type Answering } from '../../components/CommentAnswer.js';
import { CommentHistory, OWN_TEXT, useEditing } from '../../components/CommentHistory.js';
import { resolving } from '../../components/resolved.js';
import { when } from '../home/when.js';
import { commentRoute } from './commentRoute.js';
import { CopyCommentLink } from './CopyCommentLink.js';
import { templateRoot, variantSaid } from './componentUses.js';
import { percent, tagOf } from './elements.js';
import { listedAt, onRowSaid } from './listRows.js';
import { MoveLine } from './MoveLine.js';
import { useDesignFiles } from './data.js';
import { newReplyId } from './reviewData.js';
import { titleOf } from './model.js';
import { onPart, partName } from './partName.js';
import { isUnfixed, type Placed } from './places.js';
import { namedPages, styleSaid } from './stylesheet/comments.js';
import { ThenPicture } from './ThenPicture.js';
import type { Reviewing } from './useReviewing.js';
import { labelOfId, latestWith } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const STATUS = { open: 'Open', fixed: 'Fixed', resolved: 'Resolved', reopened: 'Reopened' } as const;

interface ItemProps {
  workspace: ReadyWorkspace;
  placed: Placed;
  reviewing: Reviewing;
  /** Its pin's number; none for a comment with no pin. */
  n?: number;
  /** The state it is on, said in a whole screen's list. */
  state?: string;
}

/** On a version from before the fix, which does not show it yet: the way to one that does, at this comment. */
function SeeFix({ workspace, placed: { comment: c } }: ItemProps) {
  const [search] = useSearchParams();
  const fixed = workspace.answer.versions.find((v) => v.id === c.resolution?.version);
  if (workspace.direction || !fixed || fixed.seq <= workspace.version.seq) return null;
  const now = { version: latestWith(workspace.answer, fixed.seq), state: c.state, comment: c.id, panel: 'comments' };
  return (
    <>
      {' '}
      <Link className="cm-was" to={commentRoute(workspace, search, { comment: c, screen: c.screen }, now)}>
        See the fix
      </Link>
    </>
  );
}

/** What was done with it; a direction's checkpoints have no names to say. */
function History(props: ItemProps & { editing: ReturnType<typeof useEditing> }) {
  const { workspace, reviewing, editing } = props;
  const { you, writes, readOnly } = reviewing;
  const { id } = props.placed.comment;
  return (
    <CommentHistory
      comment={props.placed.comment}
      people={reviewing.people}
      versionOf={({ version }) =>
        workspace.direction || version === undefined ? undefined : labelOfId(workspace.answer.versions, version)
      }
      fixLink={<SeeFix {...props} />}
      words={
        readOnly
          ? undefined
          : {
              editing,
              you,
              saving: writes.saving,
              onSave: (reply, text, done) => writes.reword.mutate({ id, ...reply, text }, { onSuccess: done }),
            }
      }
    />
  );
}

/** A comment on the Stylesheet: its token or motion, and where that is written. */
function WhereStyled({ design, comment }: { design: ReadyWorkspace['design']; comment: DesignComment }) {
  const { page = '', name } = comment.style ?? {};
  const title = namedPages(design).find((p) => p.id === page)?.title ?? page;
  return (
    <dl className="dz-where">
      <dt>Stylesheet</dt>
      <dd>
        {title} · {comment.element.file}
      </dd>
      {name !== undefined && (
        <>
          <dt>Named</dt>
          <dd>
            <code>{name}</code>
          </dd>
        </>
      )}
      {comment.look.browser && (
        <>
          <dt>Seen in</dt>
          <dd>{comment.look.browser}</dd>
        </>
      )}
    </dl>
  );
}

function Where({ workspace, placed: { spot, comment } }: ItemProps) {
  const { file, id, fx, fy } = spot.element;
  const tag = tagOf(workspace.design, spot.element);
  return (
    <dl className="dz-where">
      <dt>Pinned to</dt>
      <dd>
        <code>el:{id}</code> {tag ?? 'not in this version'}
      </dd>
      <dt>Offset</dt>
      <dd>
        {percent(fx)} % across, {percent(fy)} % down the element
      </dd>
      <dt>{comment.component ? 'Component' : 'Screen'}</dt>
      <dd>
        {titleOf(comment.component ?? spot.screen)} · {file}
      </dd>
      {comment.look.browser && (
        <>
          <dt>Seen in</dt>
          <dd>{comment.look.browser}</dd>
        </>
      )}
    </dl>
  );
}

/** Whether a comment was made on another version or somewhere else. A direction's checkpoints have
    no names to say it with. */
const fromElsewhere = ({ workspace, placed: { comment, moved } }: ItemProps) =>
  !workspace.direction && (comment.version !== workspace.design.versionId || moved === true);

/** "from Notes, v1", after its state where that is said. */
function From(props: ItemProps) {
  const {
    workspace,
    placed: { comment: c, moved, lacks },
  } = props;
  const on = props.state === undefined ? undefined : titleOf(props.state);
  if (!fromElsewhere(props)) return on === undefined ? null : <span className="cm-from">{on}</span>;
  const elsewhere = (moved || lacks) && onAScreen(c) ? `${titleOf(c.screen ?? '')}, ` : '';
  const from = `from ${elsewhere}${labelOfId(workspace.answer.versions, c.version)}`;
  const said = on === undefined ? from : `${on}, ${from}`;
  return (
    <span className="cm-from" {...cutTip(said)}>
      {said}
    </span>
  );
}

/** The way to see it as it was. */
function SeeThen(props: ItemProps) {
  const {
    workspace,
    placed: { comment: c },
  } = props;
  const [search] = useSearchParams();
  if (!fromElsewhere(props)) return null;
  const then = { version: c.version, state: c.state, comment: c.id, panel: 'comments' };
  return (
    <Link className="cm-was" to={commentRoute(workspace, search, { comment: c, screen: c.screen }, then)}>
      See it as it was
    </Link>
  );
}

/** Edit, delete and resolve: the author's while it is unresolved; an Admin's on anyone's. */
function Own(props: ItemProps & { onEdit: () => void }) {
  const { placed, reviewing, onEdit } = props;
  const c = placed.comment;
  const own = c.by === reviewing.you;
  const admin = useProjectRole() === 'admin';
  if (reviewing.readOnly || !(own || admin) || !isUnfixed(c)) return null;
  const { move, remove, saving } = reviewing.writes;
  return (
    <OwnActions
      own={own}
      saving={saving}
      deleting={remove.isPending}
      problem={remove.error?.message}
      onEdit={onEdit}
      onDelete={(done) => remove.mutate(c.id, { onSuccess: done })}
      onResolve={() => {
        resolving(c.id);
        move.mutate({ id: c.id, step: 'resolve' });
      }}
      fallback=".rv-comments h2"
    />
  );
}

/** "On the Button component, Quiet", or the part of it that is meant. */
function onComponentSaid(
  { design }: ReadyWorkspace,
  { component = '', variant = '' }: DesignComment,
  element: { file: string; id: string },
  name: string | undefined,
): string {
  const root = templateRoot(design, component)?.getAttribute('data-id');
  const kind = variant && `, ${variantSaid(variant)}`;
  const whole = `the ${titleOf(component)} component${kind}`;
  if (element.id === root) return `On ${whole}`;
  return `${onPart(name, element.id)} in ${whole}`;
}

/** The id a reply is sent under, kept while its box is open so that sending it again adds no second one. */
function useReplyId({ open }: Answering) {
  const id = useRef<string>(undefined);
  useEffect(() => {
    if (open !== 'reply') id.current = undefined;
  }, [open]);
  return () => (id.current ??= newReplyId());
}

function Answers({ placed: { comment: c }, reviewing, answering }: ItemProps & { answering: Answering }) {
  const replyId = useReplyId(answering);
  if (reviewing.readOnly) return null;
  const { move, saving } = reviewing.writes;
  return (
    <CommentAnswers
      status={c.status}
      answering={answering}
      saving={saving}
      onResolve={() => {
        resolving(c.id);
        move.mutate({ id: c.id, step: 'resolve' });
      }}
      onReopen={(text, done) => move.mutate({ id: c.id, step: 'reopen', ...(text && { text }) }, { onSuccess: done })}
      onReply={(text, done) => move.mutate({ id: c.id, step: 'reply', text, reply: replyId() }, { onSuccess: done })}
    />
  );
}

/** Edit, delete, resolve, reply and Copy link, at the end of its first line. */
function Tools(props: ItemProps & { onEdit: () => void; answering: Answering }) {
  const { placed, reviewing, answering, n } = props;
  return (
    <span className="cm-tools">
      <Own {...props} />
      {!reviewing.readOnly && placed.comment.status !== 'resolved' && <ReplyButton answering={answering} n={n} />}
      <CopyCommentLink {...props} />
    </span>
  );
}

/** "On the Notes card", and of a list's row which one: "On Task row 3". */
function partSaid(workspace: ReadyWorkspace, placed: Placed, design: ReadyWorkspace['design'], name?: string) {
  const { comment: c, spot, noRow } = placed;
  const part = c.component ? onComponentSaid(workspace, c, spot.element, name) : onPart(name, spot.element.id);
  const { row } = spot.element;
  const look = { screen: spot.screen, state: spot.state, profile: c.look.profile };
  const listed = row && listedAt(design, spot.element, look);
  const said = row && listed ? onRowSaid(part, listed, row.number) : part;
  return noRow ? `${said}, which has moved` : said;
}

/** The part it is on; for one that is gone, in the words of the version the comment was made on. */
function OnPart({ workspace, placed }: ItemProps) {
  const { comment: c, spot, lacks } = placed;
  const gone = lacks !== undefined && !workspace.direction;
  const files = useDesignFiles(workspace.project, gone ? c.version : undefined, true);
  const then = files.data?.version.id === c.version && files.data.parsed.ok ? files.data.parsed.design : undefined;
  const now = partName(workspace.design, spot.element, c.look.profile, spot.screen);
  const name = gone ? then && partName(then, c.element, c.look.profile, c.screen) : now;
  const said = partSaid(workspace, placed, (gone && then) || workspace.design, name);
  return <PartName said={said} id={spot.element.id} />;
}

/** What it is on: a token or motion of the Stylesheet, or a part, shown as it was when it was said of
    another version or the part is gone. */
function Subject(props: ItemProps) {
  const {
    workspace,
    placed: { comment: c, lacks },
  } = props;
  if (c.style) return <p className="part-on">{styleSaid(workspace.design, c.style)}</p>;
  const past = c.version !== workspace.design.versionId || lacks !== undefined;
  return (
    <>
      <OnPart {...props} />
      {past && !workspace.direction && (
        <ThenPicture
          project={workspace.project}
          comment={c}
          version={labelOfId(workspace.answer.versions, c.version)}
        />
      )}
    </>
  );
}

/** Where exactly, said of the one that is chosen. */
function Details(props: ItemProps) {
  const { comment } = props.placed;
  return comment.style ? <WhereStyled design={props.workspace.design} comment={comment} /> : <Where {...props} />;
}

export function DesignCommentItem(props: ItemProps) {
  const { workspace, placed, reviewing, n } = props;
  const c = placed.comment;
  const selected = reviewing.selected === c.id;
  const ref = useRef<HTMLLIElement>(null);
  const textId = useId();
  const editing = useEditing();
  const answering = useAnswering();
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  return (
    <li ref={ref} className={`cm st-${c.status}${selected ? ' is-linked' : ''}`}>
      <div className="cm-head">
        <button
          type="button"
          className="dz-cm-head"
          aria-expanded={selected}
          aria-describedby={textId}
          onClick={() => reviewing.select(placed)}
        >
          {n !== undefined && (
            <span className="cm-n">
              <span className="sr-only">Comment </span>
              {n}
            </span>
          )}
          <span className="cm-status">{STATUS[c.status]}</span>
        </button>
        <From {...props} />
        <span className="cm-end">
          <SeeThen {...props} />
          <Tools {...props} answering={answering} onEdit={() => editing.setOpen(OWN_TEXT)} />
        </span>
      </div>
      {c.move && <MoveLine design={workspace.design} move={c.move} play={reviewing.play} />}
      <Subject {...props} />
      {editing.open === OWN_TEXT && isUnfixed(c) ? (
        <CommentEdit
          text={c.text}
          saving={reviewing.writes.saving}
          onSave={(text, done) => reviewing.writes.edit.mutate({ id: c.id, text }, { onSuccess: done })}
          onDone={() => editing.done(OWN_TEXT)}
        />
      ) : (
        <p className="cm-text" id={textId}>
          {c.text}
        </p>
      )}
      <p className="cm-where">
        <Who person={personOf(reviewing.people, c.by)} />
        {` · ${when.format(new Date(c.at))}`}
      </p>
      <History {...props} editing={editing} />
      {selected && <Details {...props} />}
      <Answers {...props} answering={answering} />
    </li>
  );
}
