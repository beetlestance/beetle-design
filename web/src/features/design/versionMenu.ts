/* The rows of the versions menu of a design: the head checkpoint and the named versions, then what
   can be done with the one on view. Choosing an older one shows it read only. */
import type { DesignResponse, DesignReviewResponse } from '@beetle-design/contracts';
import type { MenuEntry } from '../../components/Menu.js';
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

/** What the row has room for: live, approved, else its day. The rest is its hover label. */
function statusOf({ version, draft }: VersionRow, answer: DesignResponse, review: DesignReviewResponse | undefined) {
  if (version.id === answer.head.id) return draft ? 'Live · draft' : 'Live';
  const approved = review?.decisions.some((d) => d.decision === 'approved' && d.version === version.id);
  return approved ? 'Approved' : day.format(new Date(version.createdAt));
}

interface Acts {
  onPick: (version: Version) => void;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
}

function compareOf({ version, label, draft, previous }: VersionRow, onCompare: Acts['onCompare']): MenuEntry[] {
  if (!previous) return [];
  const name = `Compare ${label}${draft ? ' draft' : ''} with ${previous.name}`;
  return [{ id: ` compare ${version.id}`, name, onPick: () => onCompare(version, previous) }];
}

/** Compare, of the version on view and of a draft after it, and Hand off, of the version on view, or
    of the newest named one while a draft is. */
function actionsOf(rows: VersionRow[], shown: Version, { onCompare, onHandOff }: Acts): MenuEntry[] {
  const newest = rows.find((r) => !r.draft);
  const named = rows.find((r) => r.version.id === shown.id && !r.draft) ?? newest;
  if (!named) return [];
  const { version, label: name } = named;
  const compared = rows.filter((r) => r.version.id === shown.id || (r.draft && shown.id === newest?.version.id));
  return [
    'line',
    ...compared.flatMap((r) => compareOf(r, onCompare)),
    { id: ' handoff', name: `Hand off ${name}…`, onPick: () => onHandOff({ ...version, name }) },
  ];
}

export function useVersionEntries(answer: DesignResponse, shown: Version, acts: Acts): MenuEntry[] {
  const rows = pickerRows(answer);
  const review = useDesignReview(answer.project.id).data;
  return [
    ...rows.map((row) => ({
      id: row.version.id,
      name: row.label,
      status: statusOf(row, answer, review),
      hint: [metaOf(row, answer, review), row.version.message].filter(Boolean).join('. '),
      checked: row.version.id === shown.id,
      onPick: () => acts.onPick(row.version),
    })),
    ...actionsOf(rows, shown, acts),
  ];
}
