/* The versions of a design: the head checkpoint and the named versions, then what can be done with
   the named one on view. Choosing an older one shows it read only. */
import type { DesignResponse, DesignReviewResponse } from '@beetle-design/contracts';
import { personOf } from '../../app/people.js';
import { useDesignReview } from './reviewData.js';
import { when } from '../home/when.js';
import { authorName, pickerRows, type NamedVersion, type Version, type VersionRow } from './versions.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });

/** "Live · 12 March at 09:29", "Approved by Owner · 11 March", else who made it and when. */
function metaOf({ version, draft }: VersionRow, answer: DesignResponse, review: DesignReviewResponse | undefined) {
  const made = when.format(new Date(version.createdAt));
  if (version.id === answer.head.id) return ['Live', draft && 'draft', made].filter(Boolean).join(' · ');
  const approval = review?.decisions.find((d) => d.decision === 'approved' && d.version === version.id);
  if (!approval) return `${authorName(version.by, answer.people)} · ${made}`;
  const by = personOf(review?.people, approval.decidedBy).name;
  return `Approved by ${by} · ${day.format(new Date(approval.decidedAt))}`;
}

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
  const review = useDesignReview(answer.project.id).data;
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
          title={row.version.message || undefined}
          onClick={() => onPick(row.version)}
        >
          <b>{row.label}</b>
          <span className="dz-vmeta">{metaOf(row, answer, review)}</span>
        </button>
      ))}
      <Actions row={named ?? rows.find((r) => r.version.name !== null)} onCompare={onCompare} onHandOff={onHandOff} />
    </>
  );
}
