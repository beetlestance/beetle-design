/* One comment of a design: what it says and where it is, with what its reader may do about it. Its
   author edits, deletes or resolves it while it is open; a fixed one is resolved or reopened. */
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DesignComment } from '@beetle-design/contracts';
import { useProjectRole } from '../../app/account.js';
import { copyText } from '../../app/files.js';
import { personOf } from '../../app/people.js';
import { Who } from '../../components/Avatar.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { CommentEdit, OwnActions } from '../../components/OwnComment.js';
import { PartName } from '../../components/PartName.js';
import { resolving } from '../../components/resolved.js';
import { when } from '../home/when.js';
import { commentRoute } from './commentRoute.js';
import { templateRoot, variantSaid } from './componentUses.js';
import { percent, tagOf } from './elements.js';
import { MoveLine } from './MoveLine.js';
import { useDesignFiles } from './data.js';
import { titleOf } from './model.js';
import { onPart, partName } from './partName.js';
import { isUnfixed, type Placed } from './places.js';
import { ThenPicture } from './ThenPicture.js';
import type { Reviewing } from './useReviewing.js';
import { labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });

const STATUS = { open: 'Open', fixed: 'Fixed', resolved: 'Resolved', reopened: 'Reopened' } as const;

interface ItemProps {
  workspace: ReadyWorkspace;
  placed: Placed;
  reviewing: Reviewing;
  /** Its pin's number; none for a comment with no pin. */
  n?: number;
}

/** On an older version, which does not show the fix yet: the way to the newest one, at this comment. */
function SeeFix({ workspace, placed: { comment: c } }: ItemProps) {
  const [search] = useSearchParams();
  const fixed = workspace.answer.versions.find((v) => v.id === c.resolution?.version);
  if (workspace.direction || !workspace.older || !fixed || fixed.seq <= workspace.version.seq) return null;
  const now = { version: undefined, state: c.state, comment: c.id, panel: 'comments' };
  return (
    <>
      {' '}
      <Link className="cm-was" to={commentRoute(workspace, search, { comment: c, screen: c.screen }, now)}>
        See the fix
      </Link>
    </>
  );
}

function Resolution(props: ItemProps) {
  const { workspace, reviewing } = props;
  const c = props.placed.comment;
  const resolver = c.status === 'resolved' && c.resolvedBy && personOf(reviewing.people, c.resolvedBy).name;
  const on = c.resolvedAt === undefined ? '' : `, ${day.format(new Date(c.resolvedAt))}`;
  const resolved = resolver ? `Resolved by ${resolver}${on}.` : '';
  if (!c.resolution) return resolved ? <p className="cm-res">{resolved}</p> : null;
  // A direction's checkpoints have no names to say.
  const fixedIn = workspace.direction ? '' : ` in ${labelOfId(workspace.answer.versions, c.resolution.version)}`;
  return (
    <p className="cm-res">
      Fixed{fixedIn} by <b>{personOf(reviewing.people, c.resolution.by).name}:</b> {c.resolution.note}
      {resolved && ` ${resolved}`}
      <SeeFix {...props} />
    </p>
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

/** "from Notes, v1", for a comment made on another version or somewhere else, and the way to see it
    as it was when it is no longer shown there. A direction's checkpoints have no names. */
function From({ workspace, placed: { comment: c, moved, lacks } }: ItemProps) {
  const [search] = useSearchParams();
  if (workspace.direction || (c.version === workspace.design.versionId && !moved)) return null;
  const elsewhere = (moved || lacks) && c.component === undefined ? `${titleOf(c.screen)}, ` : '';
  const then = { version: c.version, state: c.state, comment: c.id, panel: 'comments' };
  return (
    <>
      <span className="cm-from">
        from {elsewhere}
        {labelOfId(workspace.answer.versions, c.version)}
      </span>
      {moved && (
        <Link className="cm-was" to={commentRoute(workspace, search, { comment: c, screen: c.screen }, then)}>
          See it as it was
        </Link>
      )}
    </>
  );
}

/** A link to this comment in the version on view. */
function CopyLink({ workspace, placed: { comment: c, spot, lacks }, n }: ItemProps) {
  const [search] = useSearchParams();
  const [said, setSaid] = useState<string>();
  const copy = () => {
    const at = {
      comment: c.id,
      state: lacks ? undefined : spot.state,
      panel: lacks === 'screen' ? 'gone' : 'comments',
    };
    const screen = lacks === 'screen' ? workspace.design.file.entry : spot.screen;
    const link = window.location.origin + commentRoute(workspace, search, { comment: c, screen }, at);
    void copyText(link).then((ok) => setSaid(ok ? 'Link copied.' : `Copy this link: ${link}`));
  };
  return (
    <>
      <button
        type="button"
        className="icon-btn cm-copy"
        aria-label={n === undefined ? 'Copy link to comment' : `Copy link to comment ${n}`}
        {...tip(said === 'Link copied.' ? said : 'Copy link')}
        onClick={copy}
        onBlur={() => setSaid(undefined)}
      >
        <Icon name={said === 'Link copied.' ? 'approve' : 'link'} />
      </button>
      <span className={said && said !== 'Link copied.' ? 'cm-link' : 'sr-only'} role="status">
        {said}
      </span>
    </>
  );
}

function Fixed({ placed: { comment: c }, reviewing }: ItemProps) {
  if (c.status !== 'fixed' || reviewing.readOnly) return null;
  const { move, saving } = reviewing.writes;
  return (
    <div className="cm-acts">
      <button
        type="button"
        className="btn ghost cm-resolve"
        disabled={saving}
        onClick={() => {
          resolving(c.id);
          move.mutate({ id: c.id, step: 'resolve' });
        }}
      >
        Resolve
      </button>
      <button
        type="button"
        className="btn ghost"
        disabled={saving}
        onClick={() => move.mutate({ id: c.id, step: 'reopen' })}
      >
        Reopen
      </button>
    </div>
  );
}

/** Edit, delete and resolve, for the reader's own comment while it is open; an Admin resolves anyone's. */
function Own(props: ItemProps & { onEdit: () => void }) {
  const { placed, reviewing, onEdit } = props;
  const c = placed.comment;
  const admin = useProjectRole() === 'admin';
  const own = c.by === reviewing.you;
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
      fallback=".dz-comments h2"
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

/** The part it is on; for one that is gone, in the words of the version the comment was made on. */
function OnPart({ workspace, placed: { comment: c, spot, lacks } }: ItemProps) {
  const gone = lacks !== undefined && !workspace.direction;
  const files = useDesignFiles(workspace.project, gone ? c.version : undefined);
  const then = files.data?.version.id === c.version && files.data.parsed.ok ? files.data.parsed.design : undefined;
  const now = partName(workspace.design, spot.element, c.look.profile, spot.screen);
  const name = gone ? then && partName(then, c.element, c.look.profile, c.screen) : now;
  const said = c.component ? onComponentSaid(workspace, c, spot.element, name) : onPart(name, spot.element.id);
  return <PartName said={said} id={spot.element.id} />;
}

export function DesignCommentItem(props: ItemProps) {
  const { workspace, placed, reviewing, n } = props;
  const c = placed.comment;
  const selected = reviewing.selected === c.id;
  const ref = useRef<HTMLLIElement>(null);
  const textId = useId();
  const [editing, setEditing] = useState(false);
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
        <span className="cm-tools">
          <Own {...props} onEdit={() => setEditing(true)} />
          <CopyLink {...props} />
        </span>
      </div>
      {c.move && <MoveLine design={workspace.design} move={c.move} play={reviewing.play} />}
      <OnPart {...props} />
      {placed.lacks && !workspace.direction && <ThenPicture project={workspace.project} comment={c} />}
      {editing && isUnfixed(c) ? (
        <CommentEdit
          text={c.text}
          saving={reviewing.writes.saving}
          onSave={(text, done) => reviewing.writes.edit.mutate({ id: c.id, text }, { onSuccess: done })}
          onDone={() => setEditing(false)}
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
      <Resolution {...props} />
      {selected && <Where {...props} />}
      <Fixed {...props} />
    </li>
  );
}
