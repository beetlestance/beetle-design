/* The right panel while inspecting: nothing chosen, the way to choose; a part chosen, what it is,
   where it is and how it is drawn. A press on a line copies its value. */
import { useState } from 'react';
import { SidePanel } from '../../components/SidePanel.js';
import { shift } from '../../components/motion.js';
import type { PartDetail, PartRef, PartRow } from '../../../frame/parts-protocol.js';
import { GROUPS } from '../../../frame/parts-protocol.js';
import { anchorKey } from '../../../frame/protocol.js';
import { copyText } from '../../app/files.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Message } from '../../components/Message.js';
import { Select } from '../../components/Select.js';
import { shownId, type Subject } from './inspectSubject.js';
import type { Design } from './model.js';
import { MotionList } from './MotionList.js';
import type { MotionRow } from './motionRows.js';
import type { Motion } from './useMotion.js';
import { placeOf, type Place } from './usePlay.js';
import type { Inspecting } from './useInspect.js';

interface Context {
  subject: Subject;
  inspect: Inspecting;
}

const named = ({ subject }: Context, part: PartRef) => subject.name(part) ?? `el:${shownId(part.id)}`;

interface Size {
  width: number;
  height: number;
}

/** No part's key: a part's has its file before the `#`. */
const PAGE = 'page';

/** The motion tools and their rows for what is chosen. */
interface Moving {
  motion: Motion;
  rows: MotionRow[];
}

function MotionGroup({ moving }: { moving: Moving | undefined }) {
  if (!moving || moving.rows.length === 0) return null;
  return (
    <div className="ins-group ins-motion">
      <h3>Motion</h3>
      <MotionList {...moving} />
    </div>
  );
}

/** The way to choose a part with the keyboard. */
function Pick({ subject, inspect, page }: Context & { page?: Size | undefined }) {
  const { chosen, parts } = inspect;
  const value = chosen ? anchorKey(chosen) : inspect.page ? PAGE : '';
  return (
    <Select
      label="Part"
      wide
      value={value}
      options={[
        ['', 'None chosen'],
        ...(page ? [[PAGE, 'Page'] as const] : []),
        ...parts.map((part) => [anchorKey(part), subject.label(part)] as const),
      ]}
      onChange={(key) =>
        key === PAGE ? inspect.choosePage() : inspect.choose(parts.find((part) => anchorKey(part) === key))
      }
    />
  );
}

/** Where the part's link goes, opened by its row. */
interface Goes {
  title: string;
  open: () => void;
}

function GoesRow({ row, goes }: { row: PartRow; goes: Goes }) {
  return (
    <button type="button" className="ins-row ins-goes" onClick={goes.open} {...tip(`Open ${goes.title}`)}>
      <span className="ins-label">{row.label}</span>
      <span className="ins-val">
        <span>{row.value}</span>
        <Icon name="next" />
      </span>
    </button>
  );
}

function Row({ row, onCopy, copied }: { row: PartRow; onCopy: () => void; copied: boolean }) {
  const token = row.token !== null;
  return (
    <button type="button" className="ins-row" onClick={onCopy} {...tip('Copy')}>
      <span className="ins-label">{row.label}</span>
      <span className="ins-val">
        {row.swatch && <span className="ins-swatch" style={{ background: row.swatch }} aria-hidden="true" />}
        <span>{row.token ?? row.value}</span>
        {token && row.token !== row.value && <span className="ins-raw">{row.value}</span>}
        {row.loose && <span className="ins-loose">No token</span>}
        {copied && <span className="ins-copied">Copied</span>}
      </span>
    </button>
  );
}

function Rows({ rows, goes }: { rows: PartRow[]; goes: Goes | undefined }) {
  const [copied, setCopied] = useState<string>();
  return (
    <>
      {GROUPS.map((group) => {
        const list = rows.filter((r) => r.group === group);
        if (list.length === 0) return null;
        return (
          <div key={group} className="ins-group">
            <h3>{group}</h3>
            {list.map((row) =>
              row.label === 'Goes to' && goes ? (
                <GoesRow key={row.label} row={row} goes={goes} />
              ) : (
                <Row
                  key={row.label}
                  row={row}
                  copied={copied === `${group} ${row.label}`}
                  onCopy={() =>
                    void copyText(row.token ?? row.value).then((ok) =>
                      setCopied(ok ? `${group} ${row.label}` : undefined),
                    )
                  }
                />
              ),
            )}
          </div>
        );
      })}
      <p className="sr-only" role="status">
        {copied ? 'Copied' : ''}
      </p>
    </>
  );
}

/** The place the part's link names; "back" names none. */
function goesOf(design: Design, detail: PartDetail, onGo: (place: Place) => void): Goes | undefined {
  const written = detail.rows.find((r) => r.label === 'Goes to')?.value;
  const place = written === undefined ? undefined : placeOf(design, written);
  return place && { title: place.screen.title, open: () => onGo(place) };
}

type ChosenProps = Context & {
  detail: PartDetail;
  onComment: (() => void) | undefined;
  onGo: (place: Place) => void;
  moving?: Moving | undefined;
};

function Chosen(props: ChosenProps) {
  const { subject, inspect, detail, onComment, onGo } = props;
  const rows = subject.rows(detail);
  const loose = rows.filter((r) => r.loose).length;
  // Only the parts that have a name are worth going to.
  const around = detail.path.filter((part) => subject.name(part)).slice(-3);
  return (
    <>
      <div className="ins-ident">
        <b>{named(props, detail)}</b>
        <span className="ins-raw">
          {detail.width} × {detail.height}
        </span>
      </div>
      <nav className="ins-crumbs" aria-label="Where it is">
        <span>{subject.title}</span>
        {around.map((part) => (
          <button key={`${anchorKey(part)} ${part.copy}`} type="button" onClick={() => inspect.choose(part)}>
            {named(props, part)}
          </button>
        ))}
      </nav>
      {onComment && (
        <div>
          <button type="button" className="btn ghost" onClick={onComment}>
            Comment on this
          </button>
        </div>
      )}
      <MotionGroup moving={props.moving} />
      {subject.uses(detail)}
      {loose > 0 && <p className="quiet">{loose === 1 ? '1 value has no token.' : `${loose} values have no token.`}</p>}
      <Rows key={`${anchorKey(detail)} ${detail.copy}`} rows={rows} goes={goesOf(subject.design, detail, onGo)} />
    </>
  );
}

export function InspectPanel(
  props: Context & {
    onHide: () => void;
    /** Absent for one who writes nothing. */
    onComment: ((part: PartRef) => void) | undefined;
    onGo: (place: Place) => void;
    /** The page's size, where the page itself can be chosen. */
    page?: Size | undefined;
    moving?: Moving | undefined;
  },
) {
  const { inspect, onHide, onComment, page } = props;
  const { detail, chosen } = inspect;
  return (
    <SidePanel className="rv-comments dz-comments ins" aria-label="Inspect">
      <div className="thread-head">
        <h2>Inspect</h2>
        <button type="button" className="icon-btn panel-x" aria-label="Close the panel" onClick={() => shift(onHide)}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <Pick {...props} />
      {inspect.page && page && (
        <>
          <div className="ins-ident">
            <b>Page</b>
            <span className="ins-raw">
              {page.width} × {page.height}
            </span>
          </div>
          <MotionGroup moving={props.moving} />
        </>
      )}
      {!chosen && !inspect.page && (
        <Message small>
          <p className="ins-lead">Press a part to see its details.</p>
          <p>Hover shows its name and size. With one chosen, hover another to see the distance between them.</p>
        </Message>
      )}
      {detail && <Chosen {...props} detail={detail} onComment={onComment && (() => onComment(detail))} />}
      <ApproveFoot />
    </SidePanel>
  );
}
