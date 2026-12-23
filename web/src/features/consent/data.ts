/* The consent screen's read and answer of one pending MCP sign-in. */
import { useQuery } from '@tanstack/react-query';
import {
  checkConsentRedirectResponse,
  checkConsentResponse,
  type ConsentRequest,
  type ConsentResponse,
} from '@beetle-design/contracts';
import { csrfToken, getJson, write } from '../../app/api.js';

export type Consent = ConsentResponse;

const pathOf = (request: string) => `/oauth/requests/${encodeURIComponent(request)}`;

export function useConsent(request: string, ready: boolean) {
  return useQuery({
    queryKey: ['consent', request],
    queryFn: () => getJson(pathOf(request), checkConsentResponse),
    enabled: ready,
    retry: false,
    // A refetch would reset the choices, or lose an answered request.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

/** Sends the answer and returns where the browser goes back to the app. */
export async function answer(request: string, body: ConsentRequest): Promise<string> {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    csrf: await csrfToken(),
  };
  return (await write(pathOf(request), init, checkConsentRedirectResponse)).redirect;
}
