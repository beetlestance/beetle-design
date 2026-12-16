/* The Viewers row's reads and writes (decision 022, stage 2): the owner's allow-list, adding an entry
   and removing one, which signs out the browsers it no longer admits. Sentences follow the approved
   prototype (option A). */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  checkViewerEntry,
  checkViewerRemovalResponse,
  checkViewersResponse,
  type ViewersResponse,
} from '@beetle-design/contracts';
import { ApiError, csrfToken, getJson, write } from '../../app/api.js';

export type Entry = ViewersResponse['entries'][number];

export function useViewers(enabled: boolean) {
  return useQuery({ queryKey: ['viewers'], queryFn: () => getJson('/viewers', checkViewersResponse), enabled });
}

/** How an entry reads: the email, or `@` and the domain. */
export const labelOf = (entry: Pick<Entry, 'kind' | 'value'>) =>
  entry.kind === 'domain' ? `@${entry.value}` : entry.value;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** One line under an entry: who it admits or who signed in through it, the browsers signed in now,
    and when it was added. */
export function entryMeta(entry: Entry): string {
  const who =
    entry.kind === 'domain'
      ? `Every verified email at ${entry.value}, not its subdomains · ${plural(entry.people.length, 'person has', 'people have')} signed in`
      : (entry.people[0]?.name ?? (entry.people.length > 0 ? 'Signed in' : 'Has not signed in yet'));
  const now = entry.sessions > 0 ? ` · ${plural(entry.sessions, 'browser', 'browsers')} now` : '';
  return `${who}${now} · added ${day.format(new Date(entry.createdAt))}`;
}

/** What removing an entry does, said before it is confirmed. */
export function removeNote(entry: Entry): string {
  const n = entry.sessionsEnding;
  const ending =
    n > 0 ? `${plural(n, 'browser', 'browsers')} signed in through it ${n === 1 ? 'is' : 'are'} signed out now. ` : '';
  return `${ending}Anyone who also matches another entry keeps access.`;
}

/** Why an entry was refused, as a sentence under the field. */
export function refusalOf(error: unknown, typed: string): string {
  if (!(error instanceof ApiError)) return 'Beetle Design is not answering. Try again.';
  if (error.code === 'invalid_viewer_entry' && error.reason === 'format')
    return `“${typed}” is not an email or @domain.`;
  if (error.code === 'viewer_entry_exists') return `${typed.toLowerCase()} is already allowed.`;
  return error.message;
}

/** Adding and removing entries, and what the last one said. */
export function useViewerEdits() {
  const client = useQueryClient();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<string>, fail: (error: unknown) => string) => {
    setBusy(true);
    setError(undefined);
    setDone(undefined);
    try {
      setDone(await work());
      await client.invalidateQueries({ queryKey: ['viewers'] });
      return true;
    } catch (failure) {
      setError(fail(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = (raw: string) => {
    const typed = raw.trim();
    if (!typed) {
      setError('Enter an email, or @ and a domain.');
      return Promise.resolve(false);
    }
    return run(
      async () => {
        const init = { method: 'POST', csrf: await csrfToken(), body: JSON.stringify({ entry: typed }) };
        const added = await write(
          '/viewers',
          { ...init, headers: { 'content-type': 'application/json' } },
          checkViewerEntry,
        );
        return `Added ${labelOf(added)}. They can sign in now.`;
      },
      (failure) => refusalOf(failure, typed),
    );
  };
  const remove = (entry: Entry) =>
    run(
      async () => {
        const path = `/viewers/${encodeURIComponent(entry.id)}`;
        const { sessionsEnded: n } = await write(
          path,
          { method: 'DELETE', csrf: await csrfToken() },
          checkViewerRemovalResponse,
        );
        const out = n > 0 ? ` ${plural(n, 'browser was', 'browsers were')} signed out.` : '';
        return `Removed ${labelOf(entry)}.${out}`;
      },
      (failure) => `Not removed: ${failure instanceof ApiError ? failure.message : 'Beetle Design is not answering.'}`,
    );
  return { add, remove, error, done, busy, clearError: () => setError(undefined) };
}
