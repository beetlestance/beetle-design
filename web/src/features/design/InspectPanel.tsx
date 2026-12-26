/* The right panel while inspecting: nothing chosen, the way to choose; a part chosen, what it is,
   where it is and how it is drawn. A press on a line copies its value. */
import { useState } from 'react';
import type { PartDetail, PartRef, PartRow } from '../../../frame/parts-protocol.js';
import { GROUPS } from '../../../frame/parts-protocol.js';
import { anchorKey } from '../../../frame/protocol.js';
import { copyText } from '../../app/files.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { inspectRows, usesOf, type Uses } from './inspectContent.js';
import type { Design, ScreenDef } from './model.js';
import { partName } from './partName.js';
import { placeOf, type Place } from './usePlay.js';
import type { Inspecting } from './useInspect.js';

interface Context {
  design: Design;
  screen: ScreenDef;
  profile: string;
  inspect: Inspecting;
}

const named = ({ design, screen, profile }: Context, part: PartRef) =>
  partName(design, part, profile, screen.id) ?? `el:${part.id}`;

/** The way to choose a part with the keyboard. */
function Pick(context: Context) {
  const { inspect } = context;
  const { chosen, parts } = inspect;
  const value = chosen ? anchorKey(chosen) : '';
  return (
    <label className="dz-el">
      <span>Part</span>
      <select value={value} onChange={(e) => inspect.choose(parts.find((p) => anchorKey(p) === e.target.value))}>
        <option value="">None chosen</option>
        {parts.map((part) => (
          <option key={anchorKey(part)} value={anchorKey(part)}>
            {named(context, part)} (el:{part.id})
          </option>
        ))}
      </select>
    </label>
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

function Used({ uses }: { uses: Uses }) {
  return (
    <>
      <p className="quiet">
        {`Part of the ${uses.component.replaceAll('-', ' ')} component. A change to it changes `}
        {uses.total > 1 ? `all ${uses.total}.` : 'every use of it.'}
      </p>
      {uses.total > 1 && (
        <div className="ins-group">
          <h3>Used {uses.total} times</h3>
          {uses.screens.map((s) => (
            <p key={s.title} className="ins-row">
              <span className="ins-label">{s.title}</span>
              <span className="ins-val">{s.places === 1 ? '1 place' : `${s.places} places`}</span>
            </p>
          ))}
        </div>
      )}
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
};

function Chosen(props: ChosenProps) {
  const { design, screen, profile, inspect, detail, onComment, onGo } = props;
  const rows = inspectRows(design, detail, screen.id, profile);
  const loose = rows.filter((r) => r.loose).length;
  const uses = usesOf(design, detail, profile);
  // Only the parts that have a name are worth going to.
  const around = detail.path.filter((part) => partName(design, part, profile, screen.id)).slice(-3);
  return (
    <>
      <div className="ins-ident">
        <b>{named(props, detail)}</b>
        <span className="ins-raw">
          {detail.width} × {detail.height}
        </span>
      </div>
      <nav className="ins-crumbs" aria-label="Where it is">
        <span>{screen.title}</span>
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
      {loose > 0 && <p className="quiet">{loose === 1 ? '1 value has no token.' : `${loose} values have no token.`}</p>}
      <Rows key={`${anchorKey(detail)} ${detail.copy}`} rows={rows} goes={goesOf(design, detail, onGo)} />
      {uses && <Used uses={uses} />}
    </>
  );
}

export function InspectPanel(
  props: Context & {
    onHide: () => void;
    /** Absent for one who writes nothing. */
    onComment: ((part: PartRef) => void) | undefined;
    onGo: (place: Place) => void;
  },
) {
  const { inspect, onHide, onComment } = props;
  const { detail, chosen } = inspect;
  return (
    <section className="rv-comments dz-comments ins" aria-label="Inspect">
      <div className="thread-head">
        <h2>Inspect</h2>
        <button type="button" className="icon-btn panel-x" aria-label="Close the panel" onClick={onHide}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {!chosen && (
        <>
          <p className="ins-lead">Press a part to see its details.</p>
          <p className="quiet">
            Hover shows its name and size. With one chosen, hover another to see the distance between them.
          </p>
        </>
      )}
      <Pick {...props} />
      {detail && <Chosen {...props} detail={detail} onComment={onComment && (() => onComment(detail))} />}
      <ApproveFoot />
    </section>
  );
}
