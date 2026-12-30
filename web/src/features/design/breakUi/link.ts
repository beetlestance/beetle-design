/* What the link says of Break UI: the content on the board (`content`), the condition it is looked
   at under (`at`) and the finding that is open (`break`). The design's own content stays `profile`. */
import type { Condition } from '../../../../frame/protocol.js';
import type { Design } from '../model.js';
import { textCondition } from '../textSize.js';
import { lookOf, type Change } from '../view.js';
import type { SetId } from '../breaking/sets.js';
import { partsOfPlace, placeUnder, type ConditionId, type Finding, type FindingPage } from '../breaking/findings.js';

export const CONTENT_SETS: readonly { id: SetId; label: string; says: string }[] = [
  { id: 'worst', label: 'Worst case', says: 'Long, missing and one-letter values' },
  { id: 'empty', label: 'Empty', says: 'Lists with nothing in them' },
  { id: 'one', label: 'One', says: 'One item, every count at 1' },
  { id: 'many', label: 'Many', says: '1,000 rows' },
];

export const setIn = (params: URLSearchParams) => CONTENT_SETS.find((s) => s.id === params.get('content'))?.id;

/** The conditions that can be chosen: the project's larger text, none at 100 %, right to left only
    where the design supports it, and 320 px. */
export function conditionChoices(design: Design): { id: ConditionId; label: string }[] {
  const text = textCondition(design);
  return [
    ...(text ? [{ id: text, label: `Text at ${design.largestText ?? 200} %` }] : []),
    ...(design.file.rtl === true ? [{ id: 'rtl' as const, label: 'Right to left' }] : []),
    { id: '320', label: '320 px' },
  ];
}

/** The conditions on, any number together: `at=text200,rtl`. */
export function conditionsIn(design: Design, params: URLSearchParams): ConditionId[] {
  const asked = params.get('at')?.split(',') ?? [];
  return conditionChoices(design)
    .map((c) => c.id)
    .filter((id) => asked.includes(id));
}

/** What the link changes to turn one condition on or off. */
export function toggled(on: readonly ConditionId[], id: ConditionId): Change {
  const next = on.includes(id) ? on.filter((c) => c !== id) : [...on, id];
  return { at: next.join(',') || undefined, break: undefined };
}

/** Where the screen is looked at: a size, under the condition on. Break UI's run looked under one
    condition at a time, so a combination is a place of its own that it has no result for. */
export function placeOf(on: readonly ConditionId[], size: string): string {
  const [condition, ...others] = on;
  if (condition === undefined) return size;
  if (others.length > 0) return on.join(',');
  return condition === '320' ? condition : placeUnder(condition, size);
}

type Viewport = Design['file']['viewports'][number];

const byWidth = ({ file }: Design) => [...file.viewports].sort((a, b) => a.width - b.width);

/** How the board is drawn under the conditions: the one place that decides it. */
export function drawnAt(
  design: Design,
  picked: Viewport,
  on: readonly ConditionId[],
): { viewport: Viewport; conditions?: Condition[] } {
  const conditions = on.filter((c) => c !== '320');
  const rest = conditions.length > 0 ? { conditions } : {};
  if (!on.includes('320')) return { viewport: picked, ...rest };
  const narrowest = byWidth(design)[0] ?? picked;
  const height = Math.round((320 * narrowest.height) / narrowest.width);
  return { viewport: { id: picked.id, label: '320 px', width: 320, height }, ...rest };
}

/** Where to look at a finding: as now when it shows there, else where it breaks first. */
function placeFor(design: Design, { places }: Finding, params: URLSearchParams): Change {
  // A link with no size shows the window's own, as the board does.
  const now = placeOf(conditionsIn(design, params), lookOf(design, params, '').viewport.id);
  if (places.includes(now)) return {};
  for (const id of places) {
    const { condition, viewport } = partsOfPlace(id);
    const sized = design.file.viewports.some((v) => v.id === viewport);
    if (!condition && sized) return { vp: viewport, at: undefined };
    if (condition === '320') return { at: condition };
    if (sized && conditionChoices(design).some((c) => c.id === condition)) return { at: condition, vp: viewport };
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
    // It is one of the whole screen's, where closing it goes back to.
    scope: 'screen',
    finding: undefined,
    ...(page && 'set' in page ? { content: page.set } : {}),
    ...placeFor(design, finding, params),
  };
}
