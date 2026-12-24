/* The versions of a design: the head checkpoint and the named versions. Choosing an older one
   shows it read only. */
import { Fragment } from 'react';
import type { DesignResponse } from '@beetle-design/contracts';
import { when } from '../home/when.js';
import { authorName, pickerRows, type NamedVersion, type Version, type VersionRow } from './versions.js';

const metaOf = ({ version, checkpoints }: VersionRow, people: DesignResponse['people']) =>
  [
    authorName(version.by, people),
    checkpoints === undefined ? undefined : `${checkpoints} ${checkpoints === 1 ? 'checkpoint' : 'checkpoints'}`,
    when.format(new Date(version.createdAt)),
  ]
    .filter(Boolean)
    .join(' · ');

/** What can be done with a named version besides showing it. */
function Links(props: {
  row: VersionRow;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
}) {
  const { row, onCompare, onHandOff } = props;
  const { version, previous } = row;
  const { name } = version;
  if (name === null) return null;
  return (
    <div className="ho-links" role="none">
      {previous && (
        <button
          type="button"
          role="menuitem"
          className="dz-vcompare"
          aria-label={`Compare ${name} with ${previous.name}`}
          onClick={() => onCompare(version, previous)}
        >
          Compare with {previous.name}
        </button>
      )}
      <button type="button" role="menuitem" className="dz-vcompare" onClick={() => onHandOff({ ...version, name })}>
        Hand off {name}
      </button>
    </div>
  );
}

export function VersionList(props: {
  answer: DesignResponse;
  shown: Version;
  onPick: (version: Version) => void;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
}) {
  const { answer, shown, onPick, onCompare, onHandOff } = props;
  return (
    <>
      <p className="dz-menu-head" aria-hidden="true">
        Versions
      </p>
      {pickerRows(answer).map((row) => (
        <Fragment key={row.version.id}>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={row.version.id === shown.id}
            className="dz-vrow"
            onClick={() => onPick(row.version)}
          >
            <span className="dz-vhead">
              <b>{row.label}</b>
              <span className={`dz-badge ${row.draft ? 'is-warn' : 'is-ok'}`}>{row.draft ? 'draft' : 'named'}</span>
            </span>
            {row.version.message && <span className="dz-vmsg">{row.version.message}</span>}
            <span className="dz-vmeta">{metaOf(row, answer.people)}</span>
          </button>
          <Links row={row} onCompare={onCompare} onHandOff={onHandOff} />
        </Fragment>
      ))}
    </>
  );
}
