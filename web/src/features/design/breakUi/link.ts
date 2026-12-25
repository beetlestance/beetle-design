/* What the link says of Break UI: the content on the board (`content`), the condition it is looked
   at under (`at`) and the finding that is open (`break`). The design's own content stays `profile`. */
import type { Design } from '../model.js';
import type { Change } from '../view.js';
import type { SetId } from '../breaking/sets.js';
import { CONDITION_IDS, type ConditionId, type Finding, type FindingPage } from '../breaking/findings.js';

export const CONTENT_SETS: readonly { id: SetId; label: string; says: string }[] = [
  { id: 'worst', label: 'Worst case', says: 'Long, missing and one-letter values' },
  { id: 'empty', label: 'Empty', says: 'Lists with nothing in them' },
  { id: 'one', label: 'One', says: 'One item, every count at 1' },
  { id: 'many', label: 'Many', says: '1,000 rows' },
];

/** The frame draws text at one size only until it is taught to (step 3). */
const TEXT_AT_200 = false;

export const setIn = (params: URLSearchParams) => CONTENT_SETS.find((s) => s.id === params.get('content'))?.id;

export function conditionIn(params: URLSearchParams): ConditionId | undefined {
  const at = CONDITION_IDS.find((id) => id === params.get('at'));
  if (at === 'text200' && !TEXT_AT_200) return undefined;
  return at === 'rtl' ? undefined : at;
}

/** The conditions that can be chosen. */
export const CONDITION_CHOICES: readonly { id: ConditionId; label: string }[] = [
  { id: '320', label: '320 px wide' },
  ...(TEXT_AT_200 ? [{ id: 'text200' as const, label: 'Text at 200 %' }] : []),
];

type Viewport = Design['file']['viewports'][number];

/** How the board is drawn under a condition: the one place that decides it. */
export function drawnAt(
  design: Design,
  picked: Viewport,
  condition: ConditionId | undefined,
): { viewport: Viewport; textScale?: 2 } {
  if (condition === 'text200') return { viewport: picked, textScale: 2 };
  if (condition !== '320') return { viewport: picked };
  const narrowest = [...design.file.viewports].sort((a, b) => a.width - b.width)[0] ?? picked;
  const height = Math.round((320 * narrowest.height) / narrowest.width);
  return { viewport: { id: picked.id, label: '320 px', width: 320, height } };
}

/** Where to look at a finding: as now when it shows there, else where it breaks first. */
function placeFor(design: Design, { places }: Finding, params: URLSearchParams): Change {
  const now = conditionIn(params) ?? params.get('vp');
  if (now && places.includes(now)) return {};
  for (const id of places) {
    if (design.file.viewports.some((v) => v.id === id)) return { vp: id, at: undefined };
    if (CONDITION_CHOICES.some((c) => c.id === id)) return { at: id };
  }
  return {};
}

/** What the link changes to open a finding, or to close the one open. */
export function findingLink(
  design: Design,
  finding: Finding | undefined,
  page: FindingPage | undefined,
  params = new URLSearchParams(window.location.search),
): Change {
  if (!finding) return { break: undefined };
  return {
    break: finding.key,
    state: finding.state,
    panel: 'checks',
    finding: undefined,
    ...(page && 'set' in page ? { content: page.set } : {}),
    ...placeFor(design, finding, params),
  };
}
