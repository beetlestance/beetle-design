/* What Checks lists for a version, from its files and what is kept of it, with nothing drawn: what
   the renderer answers to `GET …/versions/{version}/checks` with. The page's own parts put it
   together; a state with no kept result is counted, never taken for one with nothing wrong. It
   reads markup, so it runs in a browser page (web/driver.ts). */
import type { DesignChecksResponse, DesignResults } from '@beetle-design/contracts';
import { counted, worstProblems } from '../checks/problems.js';
import { breakName, stampFor } from './breaking/names.js';
import type { ScreenResult } from './breaking/findings.js';
import type { Run } from './breaking/results.js';
import { profileOf, screenContent } from './breaking/screen.js';
import { breakProblems } from './breakUi/breakProblems.js';
import { rowsOf } from './breakUi/rowsOf.js';
import type { Sorting } from './breakUi/sorting.js';
import {
  checkName,
  everyJob,
  loadName,
  openJobs,
  planOf,
  readsStyles,
  resultOf,
  styleName,
  type CheckJob,
  type CheckResult,
} from './checkJobs.js';
import { listedProblems, type Listed } from './checkList.js';
import { checkProblems } from './checkProblems.js';
import { combinationsOf, type Combination } from './combos.js';
import { copiesIn } from './componentCopies.js';
import { readComponents } from './componentRead.js';
import { componentIndex } from './componentUses.js';
import { findingsOf } from './findings.js';
import { boardComponent, withBoards } from './boards.js';
import { boardsOf } from './sampleBoards.js';
import type { Design, ScreenDef } from './model.js';
import { addUp, drawingsOf, type ReadingOf } from './stylesInUse/adding.js';
import { styleProblems } from './stylesInUse/problems.js';
import { wayProblems } from './wayProblems.js';
import type { WayFinding } from './ways.js';

/** By name, what was found before. */
export type Kept = ReadonlyMap<string, DesignResults['results'][number]>;

/** What the installation says beside the kept results: what cannot be walked, and what a person
    sorted. */
export interface Said {
  ways: WayFinding[];
  sorting: Sorting;
}

export type ChecksList = Omit<DesignChecksResponse, 'version'>;

/** Problems listed at most; the rest are counted. */
const MOST = 5000;

const loadedFrom = (design: Design, combos: Combination[], kept: Kept) =>
  new Map(
    combos.flatMap((combo) => {
      const found = kept.get(loadName(design, combo))?.result as CheckResult | undefined;
      return found ? [[combo.key, { ok: found.loads, reason: found.reason, ms: 0 }] as const] : [];
    }),
  );

const joined = new WeakMap<Design, Design>();

/** The components' pages as a design, one for each version: the names worked out for it are kept by it. */
function withParts(design: Design): Design {
  const known = joined.get(design) ?? withBoards(design, boardsOf(design));
  joined.set(design, known);
  return known;
}

const counts = new WeakMap<Design, Map<string, number>>();

/** How many fields of content a screen shows. Kept, as reading every state of a large screen is slow:
    the renderer asks screen by screen before it asks for the list. */
export function fieldsOn(design: Design, screen: ScreenDef): number {
  const mine = counts.get(design) ?? new Map<string, number>();
  counts.set(design, mine);
  const count = mine.get(screen.id) ?? screenContent(design, screen, profileOf(screen)).fields.length;
  mine.set(screen.id, count);
  return count;
}

/** Every name under which something the list is made of may be kept. */
export function keptNames(design: Design): string[] {
  const jobs = everyJob(design);
  const parts = withParts(design);
  return [
    ...new Set([
      ...everyJob(parts).map((job) => checkName(parts, job)),
      ...combinationsOf(design).map((combo) => loadName(design, combo)),
      ...jobs.map((job) => checkName(design, job)),
      ...jobs.filter((job) => readsStyles(design, job)).map((job) => styleName(design, job)),
      ...design.screens.map((screen) => breakName(stampFor(design, screen))),
    ]),
  ];
}

/** The load and check answers, as the page has them once it has recalled all that is kept. */
function answersOf(design: Design, kept: Kept) {
  const combos = combinationsOf(design);
  const loaded = loadedFrom(design, combos, kept);
  const all = everyJob(design);
  const results = new Map(
    all.flatMap((job) => {
      const found = kept.get(checkName(design, job));
      return found ? [[job.key, found.result as CheckResult] as const] : [];
    }),
  );
  const coverage = { results: loaded, combos };
  const jobs = loaded.size === combos.length ? planOf(design, coverage) : openJobs(all, loaded, results);
  return { all, coverage, plan: { jobs, results, findings: findingsOf(jobs, results) } };
}

type Answers = ReturnType<typeof answersOf>;

/** What was found on the components' own pages, and the components with a page not yet checked. */
function pagesOf(design: Design, kept: Kept) {
  const parts = withParts(design);
  const jobs = everyJob(parts);
  const results = new Map(
    jobs.flatMap((job) => {
      const found = kept.get(checkName(parts, job));
      return found ? [[job.key, found.result as CheckResult] as const] : [];
    }),
  );
  const plan = { jobs, results, findings: findingsOf(jobs, results) };
  const open = jobs.filter((job) => !results.has(job.key)).map((job) => boardComponent(job.screen.id));
  return {
    problems: checkProblems(parts, plan, { combos: [], results: new Map() }),
    pages: parts.screens.length,
    omitted: omitted(results),
    unchecked: [...new Set(open)],
  };
}

/** The states, and their screens, of which something was never found. */
function uncheckedOf(design: Design, { all, coverage, plan }: Answers, readingOf: ReadingOf) {
  const missing = (job: CheckJob) => {
    const result = resultOf(plan.results, job);
    if (!result) return true;
    return readsStyles(design, job) && result.reason === null && !readingOf(job);
  };
  const jobs = new Map<string, CheckJob[]>();
  for (const job of all) jobs.set(job.combo, [...(jobs.get(job.combo) ?? []), job]);
  const open = coverage.combos.filter(({ key }) => {
    const load = coverage.results.get(key);
    return !load || (load.ok && (jobs.get(key) ?? []).some(missing));
  });
  return {
    states: new Set(open.map((c) => `${c.screen.id}/${c.state.id}`)).size,
    screens: [...new Set(open.map((c) => c.screen.id))],
  };
}

const NOT_RUN = { state: 'none' as const, done: 0, findings: [], held: [], unseen: [], unknown: [], worst: {} };

function breakResult(design: Design, screen: ScreenDef, kept: Kept): ScreenResult {
  const run = kept.get(breakName(stampFor(design, screen)))?.result as Run | undefined;
  return { ...(run ?? { ...NOT_RUN, reason: null }), fields: fieldsOn(design, screen), tried: '', looked: [] };
}

function componentsOf(design: Design) {
  const steps = readComponents(design, componentIndex(design, design.file.profiles[0]?.id ?? ''), copiesIn(design));
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Styles in use as Checks has it in the light theme: the theme shown decides which is read first. */
function stylesOf(design: Design, plan: Answers['plan'], coverage: Answers['coverage'], readingOf: ReadingOf) {
  const shown = design.file.skins.find((s) => s.id === 'light') ?? design.file.skins[0];
  const answered = { results: plan.results, coverage };
  return styleProblems(design, addUp(answered, drawingsOf(design, shown?.id ?? ''), readingOf));
}

type Entry = ReturnType<typeof listedProblems>[number];
type Address = ChecksList['problems'][number]['address'];

const anchored = (anchor: { file: string; id: string } | undefined): Address =>
  anchor && { file: anchor.file, id: anchor.id };

type Of<S extends Entry['source']> = Extract<Entry, { source: S }>;

const styleAddress = (problem: Of<'style'>) =>
  anchored((problem.what === 'state' ? problem.states : problem.pair[0].states)[0]?.anchor);

const wayAddress = ({ finding: { path, line } }: Of<'way'>): Address => ({
  file: path,
  ...(line === undefined ? {} : { line }),
});

const ADDRESS: { [S in Entry['source']]: (problem: Of<S>) => Address } = {
  check: ({ finding }) => anchored(finding.anchors[0]),
  break: ({ finding }) => anchored(finding.anchors[0]),
  copy: ({ anchor }) => anchored(anchor),
  unused: ({ component }) => ({ file: `components/${component}.html` }),
  structure: ({ at: [first] }) => first && { file: first.path, line: first.line },
  way: wayAddress,
  style: styleAddress,
  load: () => undefined,
};

/** Where to look: an element by its file and id, or a file and line. */
const addressOf = (problem: Entry): Address => (ADDRESS[problem.source] as (p: Entry) => Address)(problem);

const clip = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

function entryOf(design: Design, problem: Entry): ChecksList['problems'][number] {
  const { severity, kind, title, where, places, screen } = problem;
  const address = addressOf(problem);
  return {
    severity,
    kind,
    title: clip(title, 1000),
    where: clip(where, 1000),
    places: places.length,
    // What is of the whole design has a row of its own in Checks, which is no screen.
    ...(design.screens.some((s) => s.id === screen) ? { screen } : {}),
    ...(address ? { address } : {}),
  };
}

/** The words of the page's own heading (checks/ProblemList.tsx). */
function summaryOf(problems: number, { states, components, pages }: Record<'states' | 'components' | 'pages', number>) {
  const found = problems ? counted(problems, 'problem') : 'No problems';
  const looked = states === 0 && pages ? counted(pages, 'component') : counted(states, 'state');
  return `${found} in ${looked}${components ? ` and ${counted(components, 'component')}` : ''}`;
}

/** Per-drawing omissions precede grouping, so they cannot be added to the unique problem count. */
function omitted(results: ReadonlyMap<string, CheckResult>) {
  let total = 0;
  for (const result of results.values()) total += result.dropped;
  return total;
}

function summaryFor(problems: Entry[], states: number, components: number, pages: number, missing: number) {
  const summary = summaryOf(problems.length, { states, components, pages });
  const notes = missing ? ` (${counted(missing, 'finding')} omitted before grouping)` : '';
  if (problems.length <= MOST) return summary + notes;
  const of = (severity: Entry['severity']) => problems.filter((p) => p.severity === severity).length;
  return `${summary} (${of('broken')} broken, ${counted(of('error'), 'error')}, ${counted(of('warning'), 'warning')})${notes}`;
}

export function listChecks(design: Design, kept: Kept, { ways, sorting }: Said): ChecksList {
  const answers = answersOf(design, kept);
  const { coverage, plan } = answers;
  const readingOf: ReadingOf = (job) => kept.get(styleName(design, job))?.result as ReturnType<ReadingOf> | undefined;
  const rows = rowsOf(design, (screen) => breakResult(design, screen, kept), sorting);
  const parts = pagesOf(design, kept);
  const listed: Listed = {
    ways: wayProblems(design, ways),
    checks: [...checkProblems(design, plan, coverage), ...parts.problems],
    breaks: breakProblems(design, rows),
    components: componentsOf(design),
    styles: stylesOf(design, plan, coverage, readingOf),
  };
  const problems = worstProblems(listedProblems(listed));
  const states = design.screens.reduce((n, s) => n + s.states.length, 0);
  const components = listed.components.filter((p) => p.source === 'unused').length;
  const untried = rows.filter((r) => r.result.state === 'none').map((r) => r.screen.id);
  return {
    problems: problems.slice(0, MOST).map((p) => entryOf(design, p)),
    dropped: Math.max(0, problems.length - MOST),
    states,
    components,
    summary: summaryFor(problems, states, components, parts.pages, parts.omitted + omitted(plan.results)),
    unchecked: {
      ...uncheckedOf(design, answers, readingOf),
      ...(parts.unchecked.length > 0 && { components: parts.unchecked }),
    },
    untried,
  };
}
