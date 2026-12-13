/* review pull and review push: exchange a project's review.json with the installation. The ETag it
   was read with is kept beside the file (`<file>.etag`), so a push is refused if the review changed. */
import { readFile, rename, writeFile } from 'node:fs/promises';
import { checkReviewFile, type ReviewFile } from '@beetle-design/contracts';
import { InstallationError, type Client } from './client.js';

export interface ReviewTarget {
  project: string;
  /** A revision id or `latest`. */
  revision: string;
  /** Where review.json lives; the ETag goes to `<file>.etag`. */
  file: string;
}

export type Log = (line: string) => void;

const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
const pathOf = (target: ReviewTarget) =>
  `/projects/${encodeURIComponent(target.project)}/revisions/${encodeURIComponent(target.revision)}/review.json`;

/** One line of counts: cases, comments by status, and how many an agent still has to fix. */
export function reviewLine(review: ReviewFile): string {
  const comments = Object.values(review.cases).flatMap((c) => c.comments);
  const by = (status: string) => comments.filter((c) => c.status === status).length;
  const statuses = ['open', 'reopened', 'fixed', 'resolved'].map((s) => `${by(s)} ${s}`).join(', ');
  const toFix = by('open') + by('reopened');
  return `${review.product}: ${n(Object.keys(review.cases).length, 'case')}, ${n(comments.length, 'comment')} (${statuses}); ${n(toFix, 'comment')} to fix.`;
}

/** Writes through a temporary file, so a reader never sees half a review. */
async function save(file: string, text: string): Promise<void> {
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
}

async function store(target: ReviewTarget, review: ReviewFile, etag: string | undefined): Promise<void> {
  if (!etag) throw new Error('The installation answered without an ETag, so a later push could not be checked.');
  await save(target.file, `${JSON.stringify(review, null, 2)}\n`);
  await save(`${target.file}.etag`, `${etag}\n`);
}

/** Reads review.json from the installation and writes it, with its ETag, to `target.file`. */
export async function pullReview(api: Client, target: ReviewTarget, log: Log): Promise<ReviewFile> {
  const { value, etag } = await api.exchange({ method: 'GET', path: pathOf(target), check: checkReviewFile });
  await store(target, value, etag);
  log(`Wrote ${target.file}. ${reviewLine(value)}`);
  return value;
}

async function readLocal(target: ReviewTarget): Promise<{ review: ReviewFile; etag: string }> {
  const text = await readFile(target.file, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${target.file} is not valid JSON; nothing was sent.`);
  }
  const checked = checkReviewFile(parsed);
  if (!checked.ok) throw new Error(`${target.file} breaks the schema: ${checked.errors.slice(0, 5).join('; ')}.`);
  const etag = await readFile(`${target.file}.etag`, 'utf8').catch(() => undefined);
  if (!etag?.trim()) throw new Error(`${target.file}.etag is missing; run review pull first, then make your changes.`);
  return { review: checked.value, etag: etag.trim() };
}

/** Plain sentences for the refusals a push can meet; main prints them after `Refused (<code>):`. */
function explain(error: unknown, file: string): unknown {
  if (!(error instanceof InstallationError)) return error;
  if (error.code === 'review_changed')
    return new InstallationError(
      error.code,
      `The review changed on the installation after ${file} was pulled, so nothing was saved. ` +
        'Run review pull to get the current review (this replaces your file), redo your changes, then push again.',
      error.status,
    );
  if (error.code === 'review_refused')
    return new InstallationError(error.code, `Nothing was saved. ${error.message}`, error.status);
  return error;
}

/** Sends `target.file` with the ETag it was pulled with; on success saves what the installation stored. */
export async function pushReview(api: Client, target: ReviewTarget, log: Log): Promise<ReviewFile> {
  const local = await readLocal(target);
  const sent = await api
    .exchange({
      method: 'PUT',
      path: pathOf(target),
      check: checkReviewFile,
      body: local.review,
      headers: { 'if-match': local.etag },
    })
    .catch((error: unknown) => {
      throw explain(error, target.file);
    });
  await store(target, sent.value, sent.etag);
  if (sent.etag === local.etag) log(`Nothing changed: the installation already had ${target.file}.`);
  else log(`Saved ${target.file} on the installation. ${reviewLine(sent.value)}`);
  return sent.value;
}
