/* The organisations this person sees, and the one that is open: Home shows its projects. The
   choice is this browser's alone; project addresses do not name it. */
import { useCallback, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkOrganisationsResponse } from '@beetle-design/contracts';
import { useAccount, type Organisation } from './account.js';
import { getJson } from './api.js';

const KEY = 'beetle-design.organisation';
const listeners = new Set<() => void>();
/** Kept here too, for a browser that refuses storage. */
let chosen: string | null = null;

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? chosen;
  } catch {
    return chosen;
  }
}

export function openOrganisation(id: string): void {
  chosen = id;
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Not kept past this page.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The chosen organisation while it is still seen, else the oldest. */
export function useOpenOrganisation(): Organisation | undefined {
  const seen = useAccount().data?.organisations ?? [];
  const id = useSyncExternalStore(subscribe, read);
  return seen.find((organisation) => organisation.id === id) ?? seen[0];
}

/** Each organisation with its counts of projects and people. */
export function useOrganisations() {
  return useQuery({
    queryKey: ['organisations'],
    queryFn: () => getJson('/organisations', checkOrganisationsResponse),
  });
}

/** Reads again everything an organisation's change can alter: a new one shows only after the
    session is read again. */
export function useOrganisationsChanged() {
  const client = useQueryClient();
  return useCallback(
    () =>
      Promise.all(
        ['session', 'organisations', 'projects', 'activity', 'members', 'audit'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    [client],
  );
}
