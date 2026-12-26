/* What the design uses, added up from the one reading of each state (frame/checks/styles.ts): per
   value how many elements have it and in which states. Nothing is kept per element. */
import { useMemo } from 'react';
import type { Anchor } from '../../../../frame/protocol.js';
import type { IdleStyle, StyleKind, StyleReading, StyleUse } from '../../../../frame/styles-protocol.js';
import { readsStyles, resultOf, type CheckJob } from '../checkStore.js';
import type { Design } from '../model.js';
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

function addValue({ values }: Adding, job: CheckJob, { kind, value, token, count, anchor }: StyleUse) {
  const key = `${kind}:${value}`;
  let found = values.get(key);
  if (!found) values.set(key, (found = { key, kind, value, token, count: 0, states: [] }));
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

/** What a state's drawing answered: its reading, that there will be none, or nothing yet. */
function readingOf(plan: CheckedPlan, job: CheckJob): StyleReading | 'missed' | undefined {
  if (plan.coverage.results.get(job.combo)?.ok === false) return 'missed';
  const result = resultOf(plan.results, job);
  if (!result) return undefined;
  return result.styles ?? 'missed';
}

function added(jobs: CheckJob[], plan: CheckedPlan): InUse {
  const into: Adding = { values: new Map(), idle: new Map() };
  let read = 0;
  let missed = 0;
  let elements = 0;
  for (const job of jobs) {
    const reading = readingOf(plan, job);
    if (reading === 'missed') missed += 1;
    if (typeof reading !== 'object') continue;
    read += 1;
    elements += reading.elements;
    for (const use of reading.values) addValue(into, job, use);
    for (const idle of reading.idle) addIdle(into, job, idle);
  }
  const values = [...into.values.values()].sort((a, b) => b.count - a.count);
  return { total: jobs.length, read, missed, elements, values, idle: [...into.idle.values()] };
}

export function useInUse(design: Design, plan: CheckedPlan): InUse {
  const jobs = useMemo(() => everyJob(design).filter((job) => readsStyles(design, job)), [design]);
  const loaded = plan.coverage.results.size;
  return useMemo(() => added(jobs, plan), [jobs, plan.results, loaded]);
}
