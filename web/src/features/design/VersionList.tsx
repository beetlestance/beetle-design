/* The versions of a design: the head checkpoint and the named versions. Choosing an older one
   shows it read only. */
import { Fragment } from 'react';
import type { DesignResponse } from '@beetle-design/contracts';
import { when } from '../home/when.js';
import { authorName, pickerRows, type Version, type VersionRow } from './versions.js';

const metaOf = ({ version, checkpoints }: VersionRow, people: DesignResponse['people']) =>
  [
    authorName(version.by, people),
    checkpoints === undefined ? undefined : `${checkpoints} ${checkpoints === 1 ? 'checkpoint' : 'checkpoints'}`,
    when.format(new Date(version.createdAt)),
  ]
    .filter(Boolean)
    .join(' · ');

export function VersionList(props: {
  answer: DesignResponse;
  shown: Version;
  onPick: (version: Version) => void;
  onCompare: (version: Version, against: Version) => void;
}) {
  const { answer, shown, onPick, onCompare } = props;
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
          {row.previous && (
            <button
              type="button"
              role="menuitem"
              className="dz-vcompare"
              aria-label={`Compare ${row.label} with ${row.previous.name}`}
              onClick={() => row.previous && onCompare(row.version, row.previous)}
            >
              Compare with {row.previous.name}
            </button>
          )}
        </Fragment>
      ))}
    </>
  );
}
