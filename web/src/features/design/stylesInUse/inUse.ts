/* What the design uses, added up from the one reading of each state (frame/checks/styles.ts): per
   value how many elements have it and in which states. Nothing is kept per element. */
import { useMemo } from 'react';
import type { Anchor } from '../../../../frame/protocol.js';
import type { IdleStyle, StyleKind, StyleUse } from '../../../../frame/styles-protocol.js';
import { resultOf, type CheckJob } from '../checkStore.js';
import type { Design } from '../model.js';
import { askReadings, readingOf, readsStyles, useReadingChanges } from '../readingStore.js';
import type { CheckedPlan } from '../useChecks.js';
import { everyJob } from '../useKeptForDesign.js';

/** One state that has something, and how many of its elements. */
export interface InState {
  job: CheckJob;
  count: number;
  anchor?: Anchor | undefined;
}

export interface Value {
  /** Names it in the link: "text:#555555". */
  key: string;
  kind: StyleKind;
  value: string;
  token: string | null;
  /** A token gives the value and no style writes it, so it is not called by one. */
  unwritten?: boolean | undefined;
  count: number;
  states: InState[];
}

export interface Idle {
  properties: string[];
  count: number;
  states: InState[];
}

export interface InUse {
  /** States there are, those read, and those that did not load or were not checked. */
  total: number;
  read: number;
  missed: number;
  elements: number;
  values: Value[];
  idle: Idle[];
}

interface Adding {
  values: Map<string, Value>;
  idle: Map<string, Idle>;
}

function addValue({ values }: Adding, job: CheckJob, use: StyleUse) {
  const { kind, value, token, unwritten, count, anchor } = use;
  const key = `${kind}:${value}`;
  let found = values.get(key);
  if (!found) values.set(key, (found = { key, kind, value, token, unwritten, count: 0, states: [] }));
  // One state that writes the token is enough to name the value.
  else if (found.unwritten && token) Object.assign(found, { token, unwritten: undefined });
  found.count += count;
  found.states.push({ job, count, anchor });
}

function addIdle({ idle }: Adding, job: CheckJob, { properties, count, anchor }: IdleStyle) {
  const key = properties.join(' ');
  let found = idle.get(key);
  if (!found) idle.set(key, (found = { properties, count: 0, states: [] }));
  found.count += count;
  found.states.push({ job, count, anchor });
}

/** The two drawings of a state that answer for a theme: the first theme's for everything, this
    theme's for its colours and shadows. They are one drawing in the first theme. */
interface Drawn {
  full: CheckJob;
  themed: CheckJob;
}

/** What a theme's state answered: its readings, that there will be none, or nothing yet. */
function answerOf(design: Design, plan: CheckedPlan, { full, themed }: Drawn) {
  if (plan.coverage.results.get(full.combo)?.ok === false) return 'missed';
  // A drawing that could not be checked gives no reading, now or later.
  const reading = (job: CheckJob) =>
    (resultOf(plan.results, job)?.reason ?? null) === null ? readingOf(design, job) : null;
  const [all, colours] = [reading(full), reading(themed)];
  if (all === null || colours === null) return 'missed';
  return all && colours ? { all, colours } : undefined;
}

const THEMED: readonly StyleKind[] = ['text', 'background', 'border', 'shadow'];

function added(design: Design, plan: CheckedPlan, states: Drawn[]): InUse {
  const into: Adding = { values: new Map(), idle: new Map() };
  let read = 0;
  let missed = 0;
  let elements = 0;
  for (const drawn of states) {
    const answer = answerOf(design, plan, drawn);
    if (answer === 'missed') missed += 1;
    if (typeof answer !== 'object') continue;
    const { themed } = drawn;
    const { all, colours } = answer;
    read += 1;
    elements += all.elements;
    // Its pictures and links are of the theme shown.
    for (const use of colours.values) if (THEMED.includes(use.kind)) addValue(into, themed, use);
    for (const use of all.values) if (!THEMED.includes(use.kind)) addValue(into, themed, use);
    for (const idle of all.idle) addIdle(into, themed, idle);
  }
  const values = [...into.values.values()].sort((a, b) => b.count - a.count);
  return { total: states.length, read, missed, elements, values, idle: [...into.idle.values()] };
}

/** The jobs read, and each theme's two of them per state, the theme shown first. */
function drawingsOf(design: Design, shown: string) {
  const jobs = everyJob(design).filter((job) => readsStyles(design, job));
  const by = new Map(jobs.map((job) => [`${job.combo}|${job.skin}`, job]));
  const first = design.file.skins[0]?.id;
  const full = jobs.filter((job) => job.skin === first);
  const themes = [...design.file.skins]
    .sort((a, b) => Number(b.id === shown) - Number(a.id === shown))
    .map((skin) => ({
      skin,
      states: full.map((job): Drawn => ({ full: job, themed: by.get(`${job.combo}|${skin.id}`) ?? job })),
    }));
  return { jobs, themes };
}

/** What the theme shown uses, with what each theme uses for the warnings that are of every theme. */
export interface AllInUse extends InUse {
  themes: { label: string; skin: string; values: Value[] }[];
  /** Every state of every theme has answered. */
  done: boolean;
}

export function useInUse(design: Design, plan: CheckedPlan, shown: string): AllInUse {
  const { jobs, themes } = useMemo(() => drawingsOf(design, shown), [design, shown]);
  // Asked here, so only Checks asks.
  useMemo(() => askReadings(design, jobs), [design, jobs]);
  const changes = useReadingChanges(design);
  const loaded = plan.coverage.results.size;
  return useMemo(() => {
    const of = themes.map(({ skin, states }) => ({ skin, ...added(design, plan, states) }));
    return {
      ...(of[0] as InUse),
      themes: of.map(({ skin, values }) => ({ label: skin.label, skin: skin.id, values })),
      done: of.every((t) => t.read + t.missed === t.total),
    };
  }, [themes, plan.results, loaded, changes]);
}
