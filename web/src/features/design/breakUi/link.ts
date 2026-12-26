/* What the link says of Break UI: the content on the board (`content`), the condition it is looked
   at under (`at`) and the finding that is open (`break`). The design's own content stays `profile`. */
import type { Condition } from '../../../../frame/protocol.js';
import type { Design } from '../model.js';
import { lookOf, type Change } from '../view.js';
import type { SetId } from '../breaking/sets.js';
import type { ConditionId, Finding, FindingPage } from '../breaking/findings.js';

export const CONTENT_SETS: readonly { id: SetId; label: string; says: string }[] = [
  { id: 'worst', label: 'Worst case', says: 'Long, missing and one-letter values' },
  { id: 'empty', label: 'Empty', says: 'Lists with nothing in them' },
  { id: 'one', label: 'One', says: 'One item, every count at 1' },
  { id: 'many', label: 'Many', says: '1,000 rows' },
];

export const setIn = (params: URLSearchParams) => CONTENT_SETS.find((s) => s.id === params.get('content'))?.id;

const CHOICES: readonly { id: ConditionId; label: string }[] = [
  { id: 'text200', label: 'Text at 200 %' },
  { id: 'rtl', label: 'Right to left' },
  { id: '320', label: '320 px' },
];

/** The conditions that can be chosen: right to left only where the design supports it. */
export const conditionChoices = ({ file }: Design) => CHOICES.filter((c) => c.id !== 'rtl' || file.rtl === true);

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

/** Where the screen is looked at: a size, or the conditions on. Break UI's run looked under one
    condition at a time, so a combination is a place of its own that it has no result for. */
export const placeOf = (on: readonly ConditionId[], size: string) => on.join(',') || size;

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

/** Where to look at a finding: as now when it shows there, else where it breaks first. A condition
    is looked at as the run saw it, at the widest size. */
function placeFor(design: Design, { places }: Finding, params: URLSearchParams): Change {
  // A link with no size shows the window's own, as the board does.
  const now = placeOf(conditionsIn(design, params), lookOf(design, params, '').viewport.id);
  if (places.includes(now)) return {};
  for (const id of places) {
    if (design.file.viewports.some((v) => v.id === id)) return { vp: id, at: undefined };
    if (id === '320') return { at: id };
    if (conditionChoices(design).some((c) => c.id === id)) return { at: id, vp: byWidth(design).at(-1)?.id };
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
