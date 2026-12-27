import { useSyncExternalStore } from 'react';
import { checkDesignResults, checkDesignResultsFindRequest, type DesignResults } from '@beetle-design/contracts';
import { csrfToken, write } from '../../app/api.js';
import { pathOf } from './data.js';

export interface Kept {
  /** The browser that found it. */
  browser: string;
  result: object;
}

const ASKED = 10000;
type ResultKind = 'coverage' | 'checks' | 'comparison' | 'break' | 'styles';

function kindOf(name: string): ResultKind {
  if (name.startsWith('s|')) return 'comparison';
  if (name.startsWith('b|')) return 'break';
  if (name.startsWith('u|')) return 'styles';
  return name.endsWith('|load') ? 'coverage' : 'checks';
}

interface Project {
  held: Map<string, Kept>;
  /** Asked for, and of those the ones answered. */
  asked: Set<string>;
  answered: Set<string>;
  wanted: string[];
  revision: Record<ResultKind, number>;
  readers: number;
  busy: number;
}

const projects = new Map<string, Project>();
const listeners = new Set<() => void>();
let changes = 0;

function projectOf(id: string): Project {
  let found = projects.get(id);
  if (!found) {
    found = {
      held: new Map(),
      asked: new Set(),
      answered: new Set(),
      wanted: [],
      revision: { coverage: 0, checks: 0, comparison: 0, break: 0, styles: 0 },
      readers: 0,
      busy: 0,
    };
    projects.set(id, found);
  }
  return found;
}

// Discard a whole inactive project's indexes together. Never drop pending reads or writes.
function trim() {
  const free = [...projects].filter(([, p]) => !p.readers && !p.busy && !p.wanted.length);
  for (const [id] of free.slice(0, -3)) projects.delete(id);
}

export function retainResults(id: string) {
  const project = projectOf(id);
  projects.delete(id);
  projects.set(id, project);
  project.readers += 1;
  trim();
  return () => {
    project.readers -= 1;
    trim();
  };
}

const tell = (project: Project, names: string[]) => {
  const revision = ++changes;
  for (const name of names) project.revision[kindOf(name)] = revision;
  for (const changed of listeners) changed();
};

async function findSome(id: string, names: string[]): Promise<DesignResults> {
  const request = checkDesignResultsFindRequest({ names });
  if (!request.ok) throw new Error('Invalid lookup');
  const answer = await write(
    `${pathOf(id)}/results/find`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request.value),
      csrf: await csrfToken(),
    },
    checkDesignResults,
  );
  return answer;
}

async function find(id: string) {
  const project = projectOf(id);
  project.busy += 1;
  const names = project.wanted.splice(0);
  for (let from = 0; from < names.length; from += ASKED) {
    const some = names.slice(from, from + ASKED);
    try {
      for (const { name, browser, result } of (await findSome(id, some)).results)
        project.held.set(name, { browser, result });
    } catch {
      // Not answered: what is wanted is found here again.
    }
    for (const name of some) project.answered.add(name);
  }
  project.busy -= 1;
  trim();
  tell(project, names);
}

/** Asks for those not asked for yet; calls made together go in one request. */
export function askFor(id: string, names: readonly string[]) {
  const project = projectOf(id);
  const fresh = names.filter((name) => !project.asked.has(name));
  if (fresh.length === 0) return;
  for (const name of fresh) project.asked.add(name);
  if (project.wanted.length === 0) queueMicrotask(() => void find(id));
  project.wanted.push(...fresh);
}

/** Whether what is kept under this name, or that nothing is, is known. */
export const isKnown = (id: string, name: string) => projectOf(id).answered.has(name);

export function keptUnder(id: string, name: string): Kept | undefined {
  return projectOf(id).held.get(name);
}
const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

/** Only refresh views that use the kind of result that arrived for this project. */
export const useKeptChanges = (id: string | undefined, kind: ResultKind) =>
  useSyncExternalStore(subscribe, () => (id === undefined ? 0 : (projects.get(id)?.revision[kind] ?? 0)));

/** Re-read only unresolved groups, while the server actually has work outstanding. */
export function followComparisons(id: string, groups: string[][]) {
  const project = projectOf(id);
  let cancelled = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  const missing = () =>
    groups
      .filter((group) => !group.some((name) => (project.held.get(name)?.result as { same?: boolean })?.same === false))
      .flat()
      .filter((name) => !project.held.has(name));
  async function read(names: string[], changed: string[]) {
    let pending = false;
    for (let i = 0; i < names.length; i += ASKED) {
      const answer = await findSome(id, names.slice(i, i + ASKED));
      if (cancelled) return false;
      pending ||= !!answer.comparing;
      for (const { name, browser, result } of answer.results) {
        project.held.set(name, { browser, result });
        changed.push(name);
      }
    }
    return pending;
  }
  async function refresh() {
    const names = missing();
    if (!names.length || cancelled) return;
    let pending: boolean;
    const changed: string[] = [];
    try {
      pending = await read(names, changed);
      failures = 0;
    } catch {
      pending = ++failures < 3;
    }
    if (cancelled) return;
    if (pending) timer = setTimeout(() => void refresh(), 3000);
    else
      for (const name of missing())
        if (!project.answered.has(name)) {
          project.answered.add(name);
          changed.push(name);
        }
    if (changed.length) tell(project, changed);
  }
  void refresh();
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
