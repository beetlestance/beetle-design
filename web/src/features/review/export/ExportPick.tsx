/* Comment export's left pane: the comments to export. Those made on the revision on screen are
   chosen at first; those from earlier revisions sit behind a disclosure and are chosen only on
   purpose. Each list is grouped by case in the review's case order (the installation's). */
import { useId } from 'react';
import { Icon } from '../../../components/Icon.js';
import type { ExportItem, ExportList } from './data.js';

const STATUS: Record<ExportItem['status'], string> = { open: 'Open', reopened: 'Reopened' };

export interface Picking {
  chosen: ReadonlySet<string>;
  toggle: (id: string, on: boolean) => void;
  setAll: (items: readonly ExportItem[], on: boolean) => void;
  earlierOpen: boolean;
  setEarlierOpen: (open: boolean) => void;
}

const whereOf = (item: ExportItem, earlier: boolean) =>
  [
    item.skin !== null && item.viewport !== null ? `${item.skin} · ${item.viewport}` : `shot ${item.shot}`,
    item.pin && `pin ${item.pin.x}, ${item.pin.y}`,
    earlier && `revision ${item.revision.label}`,
  ]
    .filter(Boolean)
    .join(' · ');

const warningOf = (item: ExportItem) =>
  item.removedRevision
    ? 'Revision removed: exported without a link'
    : item.missingCapture
      ? 'Capture missing from its revision'
      : undefined;

function PickItem({ item, earlier, picking }: { item: ExportItem; earlier: boolean; picking: Picking }) {
  const id = `${useId()}-pick`;
  const warning = warningOf(item);
  return (
    <li className="ex-item">
      <input
        type="checkbox"
        id={id}
        checked={picking.chosen.has(item.id)}
        onChange={(event) => picking.toggle(item.id, event.target.checked)}
      />
      <label htmlFor={id}>
        <span className="ex-head">
          <span className="ex-ref">{item.ref}</span>
          <span className="ex-status">{STATUS[item.status]}</span>
        </span>
        <span className="ex-text">{item.text}</span>
        <span className="ex-where">{whereOf(item, earlier)}</span>
        {warning && <span className="ex-warn-line">{warning}</span>}
      </label>
    </li>
  );
}

function ByCase({ items, earlier, picking }: { items: readonly ExportItem[]; earlier: boolean; picking: Picking }) {
  const cases = [...new Set(items.map((item) => item.case))];
  return (
    <ul className="ex-cases">
      {cases.map((caseId) => (
        <li key={caseId} className="ex-case">
          <h4>{caseId}</h4>
          <ul>
            {items
              .filter((item) => item.case === caseId)
              .map((item) => (
                <PickItem key={item.id} item={item} earlier={earlier} picking={picking} />
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

const countOf = (items: readonly ExportItem[], chosen: ReadonlySet<string>) =>
  items.filter((item) => chosen.has(item.id)).length;

function Earlier({ list, picking }: { list: ExportList; picking: Picking }) {
  const { earlier } = list;
  if (earlier.length === 0) return null;
  return (
    <>
      <div className="ex-group">
        <button
          type="button"
          className="ex-disclose"
          aria-expanded={picking.earlierOpen}
          onClick={() => picking.setEarlierOpen(!picking.earlierOpen)}
        >
          <Icon name={picking.earlierOpen ? 'down' : 'next'} />
          From earlier revisions
        </button>
        <span className="ex-dim">{`${countOf(earlier, picking.chosen)} of ${earlier.length}`}</span>
      </div>
      {picking.earlierOpen ? (
        <ByCase items={earlier} earlier picking={picking} />
      ) : (
        <p className="ex-quiet">Not included unless you choose them: they were made on an older screenshot.</p>
      )}
    </>
  );
}

function Current({ list, picking }: { list: ExportList; picking: Picking }) {
  const { current } = list;
  const n = countOf(current, picking.chosen);
  const all = n < current.length;
  return (
    <>
      <div className="ex-group">
        <span>{`Made on ${list.revision.label}, on screen`}</span>
        <span className="ex-dim">{`${n} of ${current.length}`}</span>
        {current.length > 0 && (
          <button
            type="button"
            className="btn ghost ex-mini"
            aria-label={all ? `Choose all ${current.length} made on ${list.revision.label}` : 'Choose none of them'}
            onClick={() => picking.setAll(current, all)}
          >
            {all ? 'All' : 'None'}
          </button>
        )}
      </div>
      {current.length > 0 ? (
        <ByCase items={current} earlier={false} picking={picking} />
      ) : (
        <p className="ex-quiet">None of them were made on this revision.</p>
      )}
    </>
  );
}

export function ExportPick({ list, picking }: { list: ExportList; picking: Picking }) {
  const excluded = `${list.excluded} fixed or resolved ${list.excluded === 1 ? 'comment is' : 'comments are'} never exported.`;
  if (list.current.length === 0 && list.earlier.length === 0)
    return (
      <>
        <div className="ex-empty">
          <b>No open or reopened comments</b>
          <span>{`Nothing in ${list.project.name} is waiting for a fix, so there is nothing to export.`}</span>
        </div>
        <p className="ex-quiet">{excluded}</p>
      </>
    );
  return (
    <>
      <Current list={list} picking={picking} />
      <Earlier list={list} picking={picking} />
      <p className="ex-quiet">{excluded}</p>
    </>
  );
}
