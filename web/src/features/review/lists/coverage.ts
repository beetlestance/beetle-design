import type { Case, ReviewModel } from '../model.js';
import { labelOf, orderedShots } from '../selection.js';

/* What a bundle claims against what it holds, as Checks lists it. */

/** One line of a coverage group: a case, or a shot of it, that Review can open. */
export interface CoverageEntry {
  key: string;
  caseId: string;
  shot?: string | undefined;
  title: string;
  detail: string;
  /** A status chip at the row's end, as the reference marks a missing shot. */
  chip?: string | undefined;
}

export interface CoverageGroup {
  id: 'run' | 'missing' | 'uncaptured' | 'unlisted' | 'known' | 'unscanned' | 'no-board';
  title: string;
  /** The group's size: a number, or words such as "6 shots in 3 cases". */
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

function missing(model: ReviewModel): CoverageEntry[] {
  return model.cases.flatMap((item) =>
    model.problemsOf(item.id).missing.map((m) => ({
      key: `${item.id}\u0000${m.skin}\u0000${m.viewport}`,
      caseId: item.id,
      title: item.title,
      detail: [
        `${labelOf(model.skins, m.skin)} · ${labelOf(model.viewports, m.viewport)}`,
        m.has && `${labelOf(model.skins, m.has)} has it`,
      ]
        .filter(Boolean)
        .join(' · '),
      chip: 'missing',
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

/** Shots whose comparison failed in the run that made the bundle. */
function changedInRun(model: ReviewModel): CoverageEntry[] {
  return model.cases.flatMap((item) =>
    model.problemsOf(item.id).changed.map((shot) => ({
      key: shot.id,
      caseId: item.id,
      shot: shot.id,
      title: item.title,
      detail: [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant]
        .filter(Boolean)
        .join(' · '),
      chip: 'changed',
    })),
  );
}

/** Shots with no scan record, as one line per case with its count: not scanned is not clean. */
function unscanned(model: ReviewModel): { entries: CoverageEntry[]; shots: number } {
  let shots = 0;
  const entries = model.cases.flatMap((item) => {
    const all = orderedShots(model, item.id);
    const open = all.filter((s) => !model.scanned(s.id));
    shots += open.length;
    if (open.length === 0) return [];
    const detail = plural(open.length, 'unscanned shot');
    return [{ ...caseEntry(model, item, detail), shot: open[0]?.id }];
  });
  return { entries, shots };
}

type GroupSpec = [CoverageGroup['id'], string, CoverageEntry[], string, boolean];

/** The groups on the left: what is changed, missing or unexpected. A run has no case list: it has
    failed comparisons and test.fixme cases instead of known issues, unlisted cases and boards,
    unless the bundle has them too. */
function leftGroups(model: ReviewModel): GroupSpec[] {
  const list = model.caseList;
  const known = model.cases
    .filter((c) => model.problemsOf(c.id).known)
    .map((c) => caseEntry(model, c, c.note ?? 'Known issue'));
  const uncaptured = model.cases.flatMap((c) => {
    const reason = model.problemsOf(c.id).notCaptured;
    return reason === undefined ? [] : [caseEntry(model, c, reason)];
  });
  const unlisted = model.cases
    .filter((c) => c.status === 'unlisted')
    .map((c) => caseEntry(model, c, plural(model.shotsOf(c.id).length, 'shot')));
  // An unlisted case has no line to name a board, so it is counted under its own group, not here. An
  // upload without any design picture was not made to be compared with them.
  const drawn = model.cases.some((c) => model.hasBoard(c.id));
  const noBoard = model.cases
    .filter((c) => list && c.status !== 'unlisted' && !model.hasBoard(c.id) && (drawn || c.board))
    .map((c) =>
      caseEntry(model, c, c.board ? `Board ${c.board} not in the bundle` : 'No design picture was uploaded with it.'),
    );
  const run = changedInRun(model);
  return [
    ['run', 'Changed in this run', run, 'No screenshot comparison failed in the run', !list || run.length > 0],
    list
      ? ['missing', 'Expected but not captured', missing(model), 'Every expected shot was captured', true]
      : ['missing', 'Missing in one skin', missing(model), 'Every skin has the shots the others have', true],
    ['uncaptured', 'Not captured', uncaptured, 'Every test was captured', !list || uncaptured.length > 0],
    ['known', 'Known issues', known, 'No known issues', list || known.length > 0],
    [
      'unlisted',
      'Captured but not in the case list',
      unlisted,
      list ? 'Every captured case is in the case list' : NO_LIST,
      list || unlisted.length > 0,
    ],
    ['no-board', 'No board named', noBoard, noBoardNote(model), list],
  ];
}

/** The groups, in order. Every case and shot is counted;
    none is hidden, and a shot without a scan record is never counted as clean. */
export function coverageOf(model: ReviewModel): CoverageGroup[] {
  const groups = leftGroups(model)
    .filter(([, , , , shown]) => shown)
    .map(([id, title, entries, empty]): CoverageGroup => ({
      id,
      title,
      count: entries.length.toLocaleString(),
      empty,
      tone: id === 'no-board' ? 'mute' : 'warn',
      entries,
    }));
  const scan = unscanned(model);
  return [
    ...groups,
    {
      id: 'unscanned',
      title: 'Not scanned',
      count: `${plural(scan.shots, 'shot')} in ${plural(scan.entries.length, 'case')}`,
      empty: model.shotCount === 0 ? 'No shots to scan' : 'Every shot was scanned',
      tone: 'mute',
      entries: scan.entries,
    },
  ];
}
