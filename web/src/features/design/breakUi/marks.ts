/* Which findings are marked on the board, and where: those the page drawn there has, the open one
   first, so an element with several gets its number. */
import { anchorKey, type Anchor } from '../../../../frame/protocol.js';
import type { Finding, ScreenResult } from '../breaking/findings.js';
import type { Seen } from './useBoardLook.js';

/** An element to outline; `copy` of those drawn under one id, undefined when it is not known. */
export interface Spot {
  anchor: Anchor;
  copy: number | undefined;
}

export interface NumberedMark {
  finding: Finding;
  n: number;
  selected: boolean;
  /** The number goes on the first. */
  spots: Spot[];
}

interface View {
  opened: Finding | undefined;
  seen: Seen;
  /** The size's or condition's id. */
  place: string;
}

const spotKey = ({ anchor, copy }: Spot) => `${anchorKey(anchor)}|${copy}`;

/** The parts of a finding the page has, the one it is told by first. */
function spotsOf(finding: Finding, { seen, place, opened }: View, result: ScreenResult): Spot[] {
  // A run that looked from here lists what shows here; only those, and the open one, are marked.
  const elsewhere = result.looked.includes(place) && !finding.places.includes(place);
  if (elsewhere && finding !== opened) return [];
  const found = finding.ids.flatMap((id) => seen.get(id) ?? []);
  const told = (rule: string) => Number(rule !== finding.problem);
  return [...found]
    .sort((a, b) => told(a.rule) - told(b.rule))
    .flatMap(({ anchors, copy }) => anchors.map((anchor, i) => ({ anchor, copy: i === 0 ? copy : undefined })));
}

/** "No limit" is not a break to see: its field is pointed at while it is the one open. */
function fieldOf({ anchors: [anchor], row }: Finding): Spot[] {
  return anchor ? [{ anchor, copy: row }] : [];
}

/** Numbered as in the list. The others are Worst case's and the open one's page's alike: whatever
    of them this page has. */
export function marksOf(breaks: { left: Finding[]; result: ScreenResult }, view: View): NumberedMark[] {
  const { left, result } = breaks;
  const { opened } = view;
  const listed = opened && !left.includes(opened) ? [opened] : left;
  const taken = new Set<string>();
  const inTurn = opened ? [opened, ...listed.filter((f) => f !== opened)] : listed;
  return inTurn.flatMap((finding) => {
    const selected = finding === opened;
    const none = finding.problem === 'no-limit';
    const spots = none ? (selected ? fieldOf(finding) : []) : spotsOf(finding, view, result);
    const free = spots.filter((s) => !taken.has(spotKey(s)));
    for (const spot of free) taken.add(spotKey(spot));
    return free.length > 0 ? [{ finding, n: listed.indexOf(finding) + 1, selected, spots: free }] : [];
  });
}
