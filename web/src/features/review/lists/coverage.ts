import type { Case, ReviewModel } from '../model.js';
import { labelOf, orderedShots } from '../selection.js';

/** One line of a coverage group: a case, or a shot of it, that Review can open. */
export interface CoverageEntry {
  key: string;
  caseId: string;
  shot?: string | undefined;
  title: string;
  detail: string;
}

export interface CoverageGroup {
  id: 'missing' | 'unlisted' | 'known' | 'unscanned' | 'no-board';
  title: string;
  /** The group's size in words, e.g. "6 shots in 3 cases". */
  count: string;
  /** Said instead of the list when the group is empty. */
  empty: string;
  tone: 'warn' | 'mute';
  entries: CoverageEntry[];
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

const NO_LIST = 'No case list in this bundle';

function noBoardNote(model: ReviewModel): string {
  if (!model.caseList) return 'No case list, so no boards are expected';
  return model.cases.some((c) => c.status !== 'unlisted') ? 'Every listed case has a board' : 'No listed cases';
}

const inCases = (entries: CoverageEntry[]) => new Set(entries.map((e) => e.caseId)).size;

function missing(model: ReviewModel): CoverageEntry[] {
  return model.cases.flatMap((item) =>
    model.problemsOf(item.id).missing.map((m) => ({
      key: `${item.id}\u0000${m.skin}\u0000${m.viewport}`,
      caseId: item.id,
      title: item.title,
      detail: `${labelOf(model.skins, m.skin)} · ${labelOf(model.viewports, m.viewport)}`,
    })),
  );
}

const caseEntry = (model: ReviewModel, item: Case, detail: string): CoverageEntry => ({
  key: item.id,
  caseId: item.id,
  shot: orderedShots(model, item.id)[0]?.id,
  title: item.title,
  detail,
});

/** Shots with no scan record, as one line per case with its count: not scanned is not clean. */
function unscanned(model: ReviewModel): { entries: CoverageEntry[]; shots: number } {
  let shots = 0;
  const entries = model.cases.flatMap((item) => {
    const all = orderedShots(model, item.id);
    const open = all.filter((s) => !model.scanned(s.id));
    shots += open.length;
    if (open.length === 0) return [];
    const detail = `${open.length} of ${plural(all.length, 'shot')} not scanned`;
    return [{ ...caseEntry(model, item, detail), shot: open[0]?.id }];
  });
  return { entries, shots };
}

/** The Coverage screen's groups, in the viewer plan's order. Every case and shot is counted;
    none is hidden, and a shot without a scan record is never counted as clean. */
export function coverageOf(model: ReviewModel): CoverageGroup[] {
  const lost = missing(model);
  const unlisted = model.cases
    .filter((c) => c.status === 'unlisted')
    .map((c) => caseEntry(model, c, plural(model.shotsOf(c.id).length, 'shot')));
  const known = model.cases
    .filter((c) => c.status === 'known-issue')
    .map((c) => caseEntry(model, c, c.note ?? 'Known issue'));
  const scan = unscanned(model);
  // An unlisted case has no line to name a board, so it is counted under its own group, not here;
  // without a case list no board is expected at all.
  const noBoard = model.cases
    .filter((c) => model.caseList && c.status !== 'unlisted' && !model.hasBoard(c.id))
    .map((c) => caseEntry(model, c, c.board ? `Board ${c.board} not in the bundle` : 'No board named'));
  const casesNote = (entries: CoverageEntry[]) => plural(entries.length, 'case');
  return [
    {
      id: 'missing',
      title: 'Expected but not captured',
      count: `${plural(lost.length, 'shot')} in ${plural(inCases(lost), 'case')}`,
      // App states: only a bundle with a case list can say every expected shot was captured.
      empty: model.caseList ? 'Every expected shot was captured' : NO_LIST,
      tone: 'warn',
      entries: lost,
    },
    {
      id: 'unlisted',
      title: 'Captured but not in the case list',
      count: casesNote(unlisted),
      empty: model.caseList ? 'Every captured case is in the case list' : NO_LIST,
      tone: 'warn',
      entries: unlisted,
    },
    {
      id: 'known',
      title: 'Known issues',
      count: casesNote(known),
      empty: 'No known issues',
      tone: 'warn',
      entries: known,
    },
    {
      id: 'unscanned',
      title: 'Not scanned',
      count: `${plural(scan.shots, 'shot')} in ${plural(scan.entries.length, 'case')}`,
      empty: model.shotCount === 0 ? 'No shots to scan' : 'Every shot was scanned',
      tone: 'mute',
      entries: scan.entries,
    },
    {
      id: 'no-board',
      title: 'No board',
      count: casesNote(noBoard),
      empty: noBoardNote(model),
      tone: 'mute',
      entries: noBoard,
    },
  ];
}
