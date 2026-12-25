/* The versions of a design: the head checkpoint and the named versions, then what can be done with
   the named one on view. Choosing an older one shows it read only. */
import type { DesignResponse } from '@beetle-design/contracts';
import { when } from '../home/when.js';
import { authorName, pickerRows, type NamedVersion, type Version, type VersionRow } from './versions.js';

const metaOf = ({ version, draft }: VersionRow, people: DesignResponse['people'], head: string) =>
  [
    version.id === head && 'Live',
    draft ? 'draft' : version.message,
    authorName(version.by, people),
    when.format(new Date(version.createdAt)),
  ]
    .filter(Boolean)
    .join(' · ');

/** Compare and Hand off, of the version on view, or of the newest named one while a draft is. */
function Actions(props: {
  row: VersionRow | undefined;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
}) {
  const { row, onCompare, onHandOff } = props;
  if (!row || row.version.name === null) return null;
  const { version, previous } = row;
  const name = version.name as string;
  return (
    <>
      <div className="more-sep" role="separator" />
      {previous && (
        <button type="button" role="menuitem" className="dz-vact" onClick={() => onCompare(version, previous)}>
          Compare {name} with {previous.name}
        </button>
      )}
      <button type="button" role="menuitem" className="dz-vact is-main" onClick={() => onHandOff({ ...version, name })}>
        Hand off {name}…
      </button>
    </>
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
  const rows = pickerRows(answer);
  const named = rows.find((r) => r.version.id === shown.id && r.version.name !== null);
  return (
    <>
      <p className="dz-menu-head" aria-hidden="true">
        Design versions
      </p>
      {rows.map((row) => (
        <button
          key={row.version.id}
          type="button"
          role="menuitemradio"
          aria-checked={row.version.id === shown.id}
          className="dz-vrow"
          onClick={() => onPick(row.version)}
        >
          <b>{row.label}</b>
          <span className="dz-vmeta">{metaOf(row, answer.people, answer.head.id)}</span>
        </button>
      ))}
      <Actions row={named ?? rows.find((r) => r.version.name !== null)} onCompare={onCompare} onHandOff={onHandOff} />
    </>
  );
}
