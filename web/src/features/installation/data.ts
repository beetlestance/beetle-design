/* The Installation page's reads and writes (decision 022): the installation's facts, this
   account's sessions, and signing out one session or all of them. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  checkInstallationResponse,
  checkSessionsResponse,
  type InstallationResponse,
  type SessionsResponse,
} from '@beetle-design/contracts';
import { ApiError, deletePath, getJson } from '../../app/api.js';

export type Installation = InstallationResponse;
export type SessionItem = SessionsResponse['sessions'][number];

export function useInstallation() {
  return useQuery({ queryKey: ['installation'], queryFn: () => getJson('/installation', checkInstallationResponse) });
}

export function useSessions() {
  return useQuery({ queryKey: ['sessions'], queryFn: () => getJson('/sessions', checkSessionsResponse) });
}

/** Dates as the prototype writes them: "14 Dec 2026, 16:05" in the reader's locale. */
export const dated = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const timed = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** When a session ends: the time alone on the day it started, else the date too. */
export function endsAt(session: Pick<SessionItem, 'createdAt' | 'expiresAt'>): string {
  const start = new Date(session.createdAt);
  const end = new Date(session.expiresAt);
  return start.toDateString() === end.toDateString() ? timed.format(end) : dated.format(end);
}

/** What signing out said: a sentence for a live region, or why it failed. */
export interface SignOutNote {
  tone: 'ok' | 'fail';
  text: string;
}

/** Signs out one session or every session of this account. Signing out this browser's own session
    ends it here too: a network installation then shows sign-in, a local one starts a new session. */
export function useSignOuts(onOwnEnded: () => Promise<void>) {
  const client = useQueryClient();
  const [note, setNote] = useState<SignOutNote>();
  const [busy, setBusy] = useState(false);
  const run = async (path: string, done: string, own: boolean) => {
    setBusy(true);
    setNote(undefined);
    try {
      await deletePath(path);
      if (own) await onOwnEnded();
      else await client.invalidateQueries({ queryKey: ['sessions'] });
      setNote({ tone: 'ok', text: done });
    } catch (error) {
      const why = error instanceof ApiError ? error.message : 'Beetle Design is not answering.';
      setNote({ tone: 'fail', text: `Not signed out: ${why}` });
    } finally {
      setBusy(false);
    }
  };
  const one = (session: SessionItem) =>
    run(`/sessions/${encodeURIComponent(session.id)}`, `Signed out ${session.browser}.`, session.current);
  const everywhere = (done: string) => run('/sessions', done, true);
  return { one, everywhere, note, busy };
}
