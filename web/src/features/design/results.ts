/* What browsers found on a design's screens, kept by the installation under a name that stands for
   everything it was found from, so nobody who sees the project finds it again. A name is asked for
   once, many in one request. What is found is sent a few seconds later, together, and at once when
   the tab is hidden or closed. What a Viewer's browser finds stays in that browser. */
import { useSyncExternalStore } from 'react';
import { checkDesignResults, checkDesignResultsFindRequest, type DesignResults } from '@beetle-design/contracts';
import { csrfToken, sendJson, write } from '../../app/api.js';
import { pathOf } from './data.js';
import { shelfOf } from './remembered.js';

export interface Kept {
  /** The browser that found it. */
  browser: string;
  result: object;
}

type Item = DesignResults['results'][number];

/** Names in one request, and results and characters in one write. */
const ASKED = 10_000;
const BATCH = 200;
const BATCH_CHARACTERS = 2_000_000;
const WAIT_MS = 5000;
/** A closing page can send 64 KiB in all (`fetch` with `keepalive`); this leaves room around it. */
const PARTING_BYTES = 60_000;

const isKept = (v: unknown): v is Kept =>
  typeof v === 'object' && v !== null && typeof Reflect.get(v, 'browser') === 'string' && 'result' in v;

// What a run kept before it was the installation's to keep; nothing reads it now.
for (const old of ['beetle-design.checks.1', 'beetle-design.break.1']) {
  try {
    localStorage.removeItem(old);
  } catch {
    // Storage that is off holds nothing.
  }
}

const shelf = shelfOf<Kept>('beetle-design.results.2', isKept, 4000);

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
  unsent: Item[];
  timer: ReturnType<typeof setTimeout> | undefined;
  /** A Viewer: nothing is sent. */
  local: boolean;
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
      unsent: [],
      timer: undefined,
      local: false,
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
  const free = [...projects].filter(
    ([, p]) => !p.readers && !p.busy && !p.wanted.length && !p.unsent.length && p.timer === undefined,
  );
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
  if (name.startsWith('s|')) return projectOf(id).held.get(name);
  return projectOf(id).held.get(name) ?? shelf.get(`${id}|${name}`);
}

const stayHere = (id: string, items: Item[]) => {
  for (const { name, browser, result } of items) shelf.put(`${id}|${name}`, { browser, result });
};

/** As many as one write takes. */
function batchOf(unsent: Item[]): Item[] {
  let characters = 0;
  let n = 0;
  while (n < unsent.length && n < BATCH && characters < BATCH_CHARACTERS) {
    characters += JSON.stringify(unsent[n]).length;
    n += 1;
  }
  return unsent.splice(0, n);
}

/** Sends one batch; `parting` lets it arrive although the page closes. */
async function post(id: string, results: Item[], parting = false) {
  try {
    if (projectOf(id).local) stayHere(id, results);
    else await sendJson('POST', `${pathOf(id)}/results`, { results }, parting);
  } catch {
    // Refused or not answering: it stays in this browser.
    stayHere(id, results);
  }
}

async function send(id: string) {
  const project = projectOf(id);
  project.timer = undefined;
  project.busy += 1;
  while (project.unsent.length > 0) await post(id, batchOf(project.unsent));
  project.busy -= 1;
  trim();
}

/** Sends what waits, without waiting longer. */
export function sendWaiting() {
  for (const [id, project] of projects) {
    if (project.unsent.length === 0) continue;
    clearTimeout(project.timer);
    void send(id);
  }
}

const bytesOf = (item: Item) => new TextEncoder().encode(JSON.stringify(item)).length + 1;

/** Takes out what still fits in `room`. */
function partingOf(unsent: Item[], room: number) {
  let bytes = 0;
  let n = 0;
  for (const item of unsent.slice(0, BATCH)) {
    const size = bytesOf(item);
    if (bytes + size > room) break;
    bytes += size;
    n += 1;
  }
  return { some: unsent.splice(0, n), bytes };
}

/** The tab is hidden or closing: what waits goes now. */
function part() {
  let room = PARTING_BYTES;
  for (const [id, project] of projects) {
    if (project.unsent.length === 0) continue;
    if (!project.local) {
      const { some, bytes } = partingOf(project.unsent, room);
      room -= bytes;
      if (some.length > 0) void post(id, some, true);
    }
    // What does not fit goes as usual while the page lives, and is kept here in case it does not.
    stayHere(id, project.unsent);
  }
  sendWaiting();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) part();
});
window.addEventListener('pagehide', part);

/** Keeps one result; `name` begins with its kind (`c|`, `b|`, `s|`, `u|`). */
export function keep(id: string, name: string, found: Kept) {
  const project = projectOf(id);
  project.held.set(name, found);
  project.asked.add(name);
  project.answered.add(name);
  project.unsent.push({ name, ...found } as Item);
  project.timer ??= setTimeout(() => void send(id), WAIT_MS);
}

/** A Viewer's results are not sent. */
export function keepHereOnly(id: string, local: boolean) {
  projectOf(id).local = local;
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
