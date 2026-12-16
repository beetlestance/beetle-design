import { useQuery } from '@tanstack/react-query';
import { checkSessionResponse, type SessionResponse } from '@beetle-design/contracts';
import { getJson } from './api.js';

export type Account = SessionResponse['account'];

/** This browser's session and the account it belongs to; on loopback a session starts if there is none. */
export function useAccount() {
  return useQuery({
    queryKey: ['session'],
    queryFn: () => getJson('/session', checkSessionResponse),
    staleTime: 60_000,
    retry: false,
  });
}
