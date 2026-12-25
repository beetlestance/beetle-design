/* The Installation page's reads and writes (decision 022): the installation's facts, this
   account's sessions, signing out one session or all of them, and which screenshots are kept. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  checkInstallationResponse,
  checkScreenshotsResponse,
  checkSessionsResponse,
  type InstallationResponse,
  type SessionsResponse,
} from '@beetle-design/contracts';
import { ApiError, deletePath, getJson, sendJson } from '../../app/api.js';

export type Installation = InstallationResponse;
export type SessionItem = SessionsResponse['sessions'][number];

export function useInstallation() {
  return useQuery({ queryKey: ['installation'], queryFn: () => getJson('/installation', checkInstallationResponse) });
}

export function useSessions() {
  return useQuery({ queryKey: ['sessions'], queryFn: () => getJson('/sessions', checkSessionsResponse) });
}

/** What signing out said: a sentence for a live region, or why it failed. */
export interface SignOutNote {
  tone: 'ok' | 'fail';
  text: string;
}

/** Signs out one other session or every session of this account. Everywhere ends this browser's
    too: a network installation then shows sign-in, a local one starts a new session. */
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
    run(`/sessions/${encodeURIComponent(session.id)}`, `Signed out ${session.browser}.`, false);
  const everywhere = (done: string) => run('/sessions', done, true);
  return { one, everywhere, note, busy };
}

export type Keeping = Installation['screenshots']['keep'];

export const previewScreenshots = () => getJson('/installation/screenshots', checkScreenshotsResponse);

/** Changes which screenshots are kept; the page's facts and the audit list are read again. */
export function useKeepScreenshots() {
  const client = useQueryClient();
  return async (keep: Keeping) => {
    await sendJson('PUT', '/installation/screenshots', { keep });
    await Promise.all(['installation', 'audit'].map((key) => client.invalidateQueries({ queryKey: [key] })));
  };
}
