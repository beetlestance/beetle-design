/* Matrix filters (viewer plan, Matrix): search, show (all cases or problems only, with the
   kinds of problem), review status, skin, viewport and section. They live in the link's query,
   so a filtered matrix can be shared and survives a reload. Choices within a group widen the
   result (any of them); groups narrow it (all of them). Skin and viewport choose the columns;
   problems are counted only in those columns. */
import type { ReviewFile } from '@beetle-design/contracts';
import type { Case, ReviewModel } from '../model.js';
import { caseReview } from '../reviewState.js';

export const PROBLEMS = ['findings', 'run', 'known', 'uncaptured', 'missing', 'unlisted', 'unscanned'] as const;
/** What "Problems only" shows when no kind is chosen: every problem the bundle names, as in
    Review's queue. Not scanned is a kind of its own, chosen on purpose. */
export const ANY_PROBLEM: readonly ProblemFilter[] = ['findings', 'run', 'known', 'uncaptured', 'missing', 'unlisted'];
export const REVIEWS = ['undecided', 'approved', 'changes', 'fixed', 'open'] as const;
export const SHOWS = ['all', 'problems'] as const;
export type ProblemFilter = (typeof PROBLEMS)[number];
export type ReviewFilter = (typeof REVIEWS)[number];
export type ShowFilter = (typeof SHOWS)[number];

export const FILTER_LABEL: Record<ProblemFilter | ReviewFilter, string> = {
  findings: 'Findings',
  run: 'Changed in this run',
  known: 'Known issues',
  uncaptured: 'Not captured',
  missing: 'Missing shots',
  unlisted: 'Not in case list',
  unscanned: 'Not scanned',
  open: 'Open comments',
  approved: 'Approved',
  changes: 'Changes requested',
  fixed: 'Fixed, check it',
  undecided: 'Not reviewed',
};

/** Kinds of problem a bundle may not have at all, whose chip is left out then: a run's failed
    comparisons and `test.fixme` cases, and a case list's known issues and unlisted cases. */
export function kindInBundle(model: ReviewModel, kind: ProblemFilter): boolean {
  const has = (test: (p: ReturnType<ReviewModel['problemsOf']>) => boolean) =>
    model.cases.some((c) => test(model.problemsOf(c.id)));
  if (kind === 'run') return has((p) => p.changed.length > 0);
  if (kind === 'uncaptured') return has((p) => p.notCaptured !== undefined);
  if (kind === 'known') return has((p) => p.known);
  if (kind === 'unlisted') return has((p) => p.unlisted);
  return true;
}

export interface MatrixFilters {
  q: string;
  /** Problems only, or every case; the kinds of problem in `problems` apply only to problems. */
  show: ShowFilter;
  sections: string[];
  problems: ProblemFilter[];
  reviews: ReviewFilter[];
  skins: string[];
  viewports: string[];
  /** Changed since the link's Before: only cases with a change (revision comparison). */
  changed: boolean;
}

export type FilterGroup = Exclude<keyof MatrixFilters, 'q' | 'show' | 'changed'>;

/** The query key of each filter; list filters repeat the key, one value each. */
export const FILTER_PARAMS: Record<keyof MatrixFilters, string> = {
  q: 'q',
  show: 'show',
  sections: 'section',
  problems: 'problem',
  reviews: 'review',
  skins: 'skin',
  viewports: 'viewport',
  changed: 'changed',
};

const MAX_QUERY = 200;

const GROUPS: FilterGroup[] = ['sections', 'problems', 'reviews', 'skins', 'viewports'];

const pick = <T extends string>(values: string[], allowed: readonly T[]): T[] =>
  allowed.filter((a) => values.includes(a));

/** The filters in a link, checked like any input: unknown values are dropped. A link that
    names a kind of problem shows problems only (`problemsOnly`), as before `show` existed. */
export function readFilters(params: URLSearchParams, model: ReviewModel): MatrixFilters {
  const all = (key: keyof MatrixFilters) => params.getAll(FILTER_PARAMS[key]);
  const sections = new Set(model.cases.map((c) => c.section));
  return {
    q: (params.get(FILTER_PARAMS.q) ?? '').slice(0, MAX_QUERY),
    show: params.get(FILTER_PARAMS.show) === 'problems' ? 'problems' : 'all',
    sections: [...new Set(all('sections'))].filter((s) => sections.has(s)),
    problems: pick(all('problems'), PROBLEMS),
    // Review is one choice: a link with several values (from before) keeps the first valid one.
    reviews: all('reviews')
      .filter((v): v is ReviewFilter => (REVIEWS as readonly string[]).includes(v))
      .slice(0, 1),
    skins: pick(
      all('skins'),
      model.skins.map((s) => s.id),
    ),
    viewports: pick(
      all('viewports'),
      model.viewports.map((v) => v.id),
    ),
    changed: params.get(FILTER_PARAMS.changed) === '1',
  };
}

/** The link's query with `filters` in place of the old ones; everything else is kept. */
export function writeFilters(params: URLSearchParams, filters: MatrixFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of Object.values(FILTER_PARAMS)) next.delete(key);
  if (filters.q.trim()) next.set(FILTER_PARAMS.q, filters.q);
  if (filters.show === 'problems') next.set(FILTER_PARAMS.show, 'problems');
  if (filters.changed) next.set(FILTER_PARAMS.changed, '1');
  for (const group of GROUPS) for (const value of filters[group]) next.append(FILTER_PARAMS[group], value);
  return next;
}

/** Problems only: chosen, or implied by a chosen kind of problem. */
export const problemsOnly = (f: MatrixFilters) => f.show === 'problems' || f.problems.length > 0;

/** How many filters are on: each choice, the search, and Problems only. */
export const activeCount = (f: MatrixFilters) =>
  GROUPS.reduce((n, g) => n + f[g].length, 0) +
  (f.q.trim() ? 1 : 0) +
  (f.show === 'problems' && f.problems.length === 0 ? 1 : 0) +
  (f.changed ? 1 : 0);

export const NO_FILTERS: MatrixFilters = {
  q: '',
  show: 'all',
  sections: [],
  problems: [],
  reviews: [],
  skins: [],
  viewports: [],
  changed: false,
};

/** Every term of the search appears in the case's id, title, section, note or board. */
export function matchesSearch(item: Case, q: string): boolean {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = [item.id, item.title, item.section, item.note ?? '', item.board ?? ''].join('\n').toLowerCase();
  return terms.every((t) => text.includes(t));
}

type InColumns = (skin: string, viewport: string) => boolean;

function columnTest(f: MatrixFilters): InColumns {
  const skins = new Set(f.skins);
  const viewports = new Set(f.viewports);
  return (skin, viewport) => (skins.size === 0 || skins.has(skin)) && (viewports.size === 0 || viewports.has(viewport));
}

/** The problems a case has in the chosen columns. */
function problemsIn(model: ReviewModel, item: Case, inColumns: InColumns): Set<ProblemFilter> {
  const found = new Set<ProblemFilter>();
  for (const shot of model.shotsOf(item.id)) {
    if (!inColumns(shot.skin, shot.viewport)) continue;
    if (model.findingsOf(shot.id).length > 0) found.add('findings');
    if (!model.scanned(shot.id)) found.add('unscanned');
  }
  const p = model.problemsOf(item.id);
  if (p.missing.some((m) => inColumns(m.skin, m.viewport))) found.add('missing');
  if (p.known) found.add('known');
  if (p.notCaptured !== undefined) found.add('uncaptured');
  if (p.changed.some((s) => inColumns(s.skin, s.viewport))) found.add('run');
  if (p.unlisted) found.add('unlisted');
  return found;
}

function reviewsOf(model: ReviewModel, file: ReviewFile | undefined, item: Case): Set<ReviewFilter> {
  const r = caseReview(model, file, item.id);
  const found = new Set<ReviewFilter>([r.status]);
  if (r.open > 0) found.add('open');
  return found;
}

interface Entry {
  item: Case;
  problems: Set<ProblemFilter>;
  reviews: Set<ReviewFilter>;
}

const anyOf = <T>(chosen: readonly T[], has: Set<T>) => chosen.length === 0 || chosen.some((c) => has.has(c));

/** All cases, or problems only: the kinds chosen, or any problem when none is. */
function showsProblems(f: MatrixFilters, has: Set<ProblemFilter>): boolean {
  if (!problemsOnly(f)) return true;
  return (f.problems.length > 0 ? f.problems : ANY_PROBLEM).some((p) => has.has(p));
}

/** Whether an entry passes every row filter except `skip` (for that group's counts). */
function passes(f: MatrixFilters, e: Entry, skip?: FilterGroup): boolean {
  if (skip !== 'sections' && f.sections.length > 0 && !f.sections.includes(e.item.section)) return false;
  if (skip !== 'problems' && !showsProblems(f, e.problems)) return false;
  return skip === 'reviews' || anyOf(f.reviews, e.reviews);
}

/** How many cases each choice would show, given the other groups (faceted counts). Skins and
    viewports count the shots of the cases shown. */
export type FilterCounts = Record<FilterGroup, Map<string, number>>;

function bump(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function countsOf(model: ReviewModel, f: MatrixFilters, entries: Entry[], shown: Case[]): FilterCounts {
  const counts: FilterCounts = {
    sections: new Map(),
    problems: new Map(),
    reviews: new Map(),
    skins: new Map(),
    viewports: new Map(),
  };
  for (const e of entries) {
    if (passes(f, e, 'sections')) bump(counts.sections, e.item.section);
    if (passes(f, e, 'problems')) for (const p of e.problems) bump(counts.problems, p);
    if (passes(f, e, 'reviews')) for (const r of e.reviews) bump(counts.reviews, r);
  }
  for (const item of shown)
    for (const shot of model.shotsOf(item.id)) {
      bump(counts.skins, shot.skin);
      bump(counts.viewports, shot.viewport);
    }
  return counts;
}

export interface FilterResult {
  /** The cases shown, in manifest order. */
  cases: Case[];
  counts: FilterCounts;
}

/** Applies the filters to every case. Runs in one pass over the shots per change, which stays
    well under a frame at 20,000 shots. Changed since keeps the cases in `changed` (none until
    the comparison has arrived). */
export function applyFilters(
  model: ReviewModel,
  file: ReviewFile | undefined,
  f: MatrixFilters,
  changed?: ReadonlySet<string>,
): FilterResult {
  const inColumns = columnTest(f);
  const entries: Entry[] = model.cases
    .filter((item) => matchesSearch(item, f.q) && (!f.changed || changed?.has(item.id) === true))
    .map((item) => ({ item, problems: problemsIn(model, item, inColumns), reviews: reviewsOf(model, file, item) }));
  const cases = entries.filter((e) => passes(f, e)).map((e) => e.item);
  return { cases, counts: countsOf(model, f, entries, cases) };
}

/** Skins and viewports are toggles, all on by default (none chosen is all). Turning one off
    keeps the rest; turning the last one off does nothing; all on again is none chosen. */
export function toggleOn(all: readonly string[], chosen: readonly string[], id: string): string[] {
  const on = chosen.length === 0 ? all : chosen;
  const next = on.includes(id) ? on.filter((v) => v !== id) : all.filter((v) => v === id || on.includes(v));
  if (next.length === 0) return [...chosen];
  return next.length === all.length ? [] : next;
}
