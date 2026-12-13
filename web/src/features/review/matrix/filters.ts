/* Matrix filters (viewer plan, Matrix): search, section, problems, review status, skin and
   viewport. They live in the link's query, so a filtered matrix can be shared and survives a
   reload. Choices within a group widen the result (any of them); groups narrow it (all of them).
   Skin and viewport choose the columns; problems are counted only in those columns. */
import type { ReviewFile } from '@beetle-design/contracts';
import type { Case, ReviewModel } from '../model.js';
import { caseReview } from '../reviewState.js';

export const PROBLEMS = ['findings', 'missing', 'unscanned'] as const;
export const REVIEWS = ['open', 'approved', 'changes', 'undecided'] as const;
export type ProblemFilter = (typeof PROBLEMS)[number];
export type ReviewFilter = (typeof REVIEWS)[number];

export const FILTER_LABEL: Record<ProblemFilter | ReviewFilter, string> = {
  findings: 'Findings',
  missing: 'Missing shots',
  unscanned: 'Not scanned',
  open: 'Open comments',
  approved: 'Approved',
  changes: 'Changes requested',
  undecided: 'Not reviewed',
};

export interface MatrixFilters {
  q: string;
  sections: string[];
  problems: ProblemFilter[];
  reviews: ReviewFilter[];
  skins: string[];
  viewports: string[];
}

export type FilterGroup = Exclude<keyof MatrixFilters, 'q'>;

/** The query key of each filter; list filters repeat the key, one value each. */
export const FILTER_PARAMS: Record<keyof MatrixFilters, string> = {
  q: 'q',
  sections: 'section',
  problems: 'problem',
  reviews: 'review',
  skins: 'skin',
  viewports: 'viewport',
};

const MAX_QUERY = 200;

const GROUPS: FilterGroup[] = ['sections', 'problems', 'reviews', 'skins', 'viewports'];

const pick = <T extends string>(values: string[], allowed: readonly T[]): T[] =>
  allowed.filter((a) => values.includes(a));

/** The filters in a link, checked like any input: unknown values are dropped. */
export function readFilters(params: URLSearchParams, model: ReviewModel): MatrixFilters {
  const all = (key: keyof MatrixFilters) => params.getAll(FILTER_PARAMS[key]);
  const sections = new Set(model.cases.map((c) => c.section));
  return {
    q: (params.get(FILTER_PARAMS.q) ?? '').slice(0, MAX_QUERY),
    sections: [...new Set(all('sections'))].filter((s) => sections.has(s)),
    problems: pick(all('problems'), PROBLEMS),
    reviews: pick(all('reviews'), REVIEWS),
    skins: pick(
      all('skins'),
      model.skins.map((s) => s.id),
    ),
    viewports: pick(
      all('viewports'),
      model.viewports.map((v) => v.id),
    ),
  };
}

/** The link's query with `filters` in place of the old ones; everything else is kept. */
export function writeFilters(params: URLSearchParams, filters: MatrixFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of Object.values(FILTER_PARAMS)) next.delete(key);
  if (filters.q.trim()) next.set(FILTER_PARAMS.q, filters.q);
  for (const group of GROUPS) for (const value of filters[group]) next.append(FILTER_PARAMS[group], value);
  return next;
}

export const activeCount = (f: MatrixFilters) => GROUPS.reduce((n, g) => n + f[g].length, 0) + (f.q.trim() ? 1 : 0);

export const NO_FILTERS: MatrixFilters = { q: '', sections: [], problems: [], reviews: [], skins: [], viewports: [] };

/** Every term of the search appears in the case's id, title, note or board. */
export function matchesSearch(item: Case, q: string): boolean {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = [item.id, item.title, item.note ?? '', item.board ?? ''].join('\n').toLowerCase();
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
  if (model.problemsOf(item.id).missing.some((m) => inColumns(m.skin, m.viewport))) found.add('missing');
  return found;
}

function reviewsOf(model: ReviewModel, file: ReviewFile | undefined, item: Case): Set<ReviewFilter> {
  const r = caseReview(model, file, item.id);
  const found = new Set<ReviewFilter>([r.decision ?? 'undecided']);
  if (r.open > 0) found.add('open');
  return found;
}

interface Entry {
  item: Case;
  problems: Set<ProblemFilter>;
  reviews: Set<ReviewFilter>;
}

const anyOf = <T>(chosen: T[], has: Set<T>) => chosen.length === 0 || chosen.some((c) => has.has(c));

/** Whether an entry passes every row filter except `skip` (for that group's counts). */
function passes(f: MatrixFilters, e: Entry, skip?: FilterGroup): boolean {
  if (skip !== 'sections' && f.sections.length > 0 && !f.sections.includes(e.item.section)) return false;
  if (skip !== 'problems' && !anyOf(f.problems, e.problems)) return false;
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
    well under a frame at 20,000 shots. */
export function applyFilters(model: ReviewModel, file: ReviewFile | undefined, f: MatrixFilters): FilterResult {
  const inColumns = columnTest(f);
  const entries: Entry[] = model.cases
    .filter((item) => matchesSearch(item, f.q))
    .map((item) => ({ item, problems: problemsIn(model, item, inColumns), reviews: reviewsOf(model, file, item) }));
  const cases = entries.filter((e) => passes(f, e)).map((e) => e.item);
  return { cases, counts: countsOf(model, f, entries, cases) };
}
