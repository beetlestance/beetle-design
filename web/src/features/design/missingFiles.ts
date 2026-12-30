/* The text of the versions read last, so that another version of the design is asked for by what it
   does not share with one of them, and one of them not at all. Versions share the text of a file they
   have in common, so a few cost little more than one. */
import { checkDesignFilesResponse, type DesignFilesResponse } from '@beetle-design/contracts';
import { getJson, getKept } from '../../app/api.js';

/** As many versions as are kept, the one read last being the last. */
const KEPT = 6;
/** In characters, a file that several versions share being counted once. */
const MOST_TEXT = 16_000_000;

const kept = new Map<string, DesignFilesResponse>();
/** By design, the reads under way. */
const reading = new Map<string, Set<Promise<unknown>>>();

interface Asked {
  project: string;
  version: string;
  /** Where a version's files are read. */
  pathOf: (version: string) => string;
}

const keyOf = (project: string, id: string) => `${project}/${id}`;

function tooMuch() {
  const texts = new Map([...kept.values()].flatMap((a) => a.files.map((f) => [f.sha256, f.text.length] as const)));
  return kept.size > KEPT || [...texts.values()].reduce((sum, n) => sum + n, 0) > MOST_TEXT;
}

function keep(key: string, answer: DesignFilesResponse) {
  kept.delete(key);
  kept.set(key, answer);
  while (kept.size > 0 && tooMuch()) kept.delete(kept.keys().next().value as string);
}

/** The version of this design read last. */
const baseOf = (project: string) => [...kept].findLast(([key]) => key.startsWith(`${project}/`))?.[1];

function assemble(answer: DesignFilesResponse, base: DesignFilesResponse): DesignFilesResponse | undefined {
  const { version, reused } = answer;
  if (!reused) return answer;
  const files = [...answer.files];
  if (files.length + reused.length > 2000) return;
  const texts = new Map([...base.files, ...files].map((f) => [f.sha256, f.text]));
  for (const ref of reused) {
    const text = texts.get(ref.sha256);
    if (text === undefined) return;
    files.push({ ...ref, text });
  }
  if (new Set(files.map((f) => f.path)).size !== files.length) return;
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { version, files };
}

/** The version of a design whose files the browser kept whole, so that a page opened anew starts
    from it. */
const wholeKey = (project: string) => `beetle-design.whole-version.${project}`;

function noteWhole(project: string, version: string | undefined) {
  try {
    if (version) localStorage.setItem(wholeKey(project), version);
    else localStorage.removeItem(wholeKey(project));
  } catch {
    // Storage is off or full: the next page asks for a version whole.
  }
}

function notedWhole(project: string) {
  try {
    return localStorage.getItem(wholeKey(project));
  } catch {
    return null;
  }
}

async function wholeOf({ project, version, pathOf }: Asked) {
  const id = notedWhole(project);
  // The one asked for itself: asking for it whole is answered from what the browser kept.
  return id && id !== version ? getKept(pathOf(id), checkDesignFilesResponse) : undefined;
}

const lengthOf = (files: DesignFilesResponse['files']) => files.reduce((sum, f) => sum + f.text.length, 0);

async function readMissing(asked: Asked, signal: AbortSignal) {
  const { project, version, pathOf } = asked;
  const read = (suffix: string) => getJson(pathOf(version) + suffix, checkDesignFilesResponse, signal);
  const base = baseOf(project) ?? (await wholeOf(asked));
  if (base) {
    const answer = await read(`?since=${base.version.id}`);
    const assembled = assemble(answer, base);
    // Too little is shared by now: the next page opened anew asks for one whole again.
    if (assembled && lengthOf(answer.files) * 2 > lengthOf(assembled.files)) noteWhole(project, undefined);
    if (assembled) return assembled;
  }
  const full = await read('');
  if (full.reused?.length) throw new Error('Missing files in the requested version.');
  noteWhole(project, version);
  return full;
}

/** With nothing kept to compare with, a version read in the background lets the one being opened
    arrive first: it is then asked for by what differs, and does not share the line with it. */
async function afterOpening(project: string, signal: AbortSignal) {
  // Reads that start together are all under way by the next task.
  await new Promise((done) => setTimeout(done));
  while (!baseOf(project) && reading.get(project)?.size) {
    await Promise.allSettled(reading.get(project) ?? []);
    signal.throwIfAborted();
  }
}

export async function readVersionFiles(asked: Asked, background: boolean, signal: AbortSignal) {
  const { project, version } = asked;
  const key = keyOf(project, version);
  if (background) await afterOpening(project, signal);
  const known = kept.get(key);
  const answered = known ? Promise.resolve(known) : readMissing(asked, signal);
  const now = reading.get(project) ?? new Set();
  reading.set(project, now.add(answered));
  try {
    const answer = await answered;
    keep(key, answer);
    return answer;
  } finally {
    now.delete(answered);
  }
}
