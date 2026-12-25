/* Personal access tokens' reads, writes and wording (decision 022, stage 3). */
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkTokenCreatedResponse,
  checkTokensResponse,
  type TokenCreatedResponse,
  type TokensResponse,
} from '@beetle-design/contracts';
import type { SessionResponse } from '@beetle-design/contracts';
import { runsInstallation } from '../../app/account.js';
import { csrfToken, deletePath, getJson, write } from '../../app/api.js';

export type Token = TokensResponse['tokens'][number];
export type Permission = Token['permissions'][number];

export const permissions: { value: Permission; name: string; help: string }[] = [
  { value: 'read', name: 'Read', help: 'Projects, screenshots, designs and review comments' },
  {
    value: 'comment',
    name: 'Comment and decide',
    help: 'Comment, resolve, reopen and decide, under its person’s name',
  },
  { value: 'upload', name: 'Upload', help: 'Upload and import bundles' },
  { value: 'edit_designs', name: 'Edit designs', help: 'Change design files and take screen locks' },
];

export const permissionName = (value: Permission) => permissions.find((p) => p.value === value)?.name ?? value;

/** The permissions this account's role can use on some project; the installation checks again. */
export function allowed(session: SessionResponse | undefined): ReadonlySet<Permission> {
  const found = new Set<Permission>(['read']);
  if (!session) return found;
  const roles = [...session.organisations, ...session.projects].map((found) => found.role);
  const writes = runsInstallation(session) || roles.includes('admin');
  if (writes || roles.includes('reviewer')) found.add('comment');
  if (writes) found.add('upload').add('edit_designs');
  return found;
}

/** The live tokens: one's own, or everyone's for the Owner and Admins. */
export function useTokens(all: boolean) {
  return useInfiniteQuery({
    queryKey: ['tokens', all],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams(all ? { all: '1' } : {});
      if (pageParam) query.set('cursor', pageParam);
      return getJson(`/tokens?${query.toString()}`, checkTokensResponse);
    },
    initialPageParam: '',
    getNextPageParam: (page) => page.next ?? undefined,
  });
}

/** Reads the token and audit lists again after a change. */
export function useTokensChanged() {
  const client = useQueryClient();
  return () => Promise.all(['tokens', 'audit'].map((key) => client.invalidateQueries({ queryKey: [key] })));
}

export interface NewToken {
  name: string;
  permissions: Permission[];
  days: number;
}

export async function createToken(input: NewToken): Promise<TokenCreatedResponse> {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
    csrf: await csrfToken(),
  };
  return write('/tokens', init, checkTokenCreatedResponse);
}

export const revokeToken = (token: Token) => deletePath(`/tokens/${encodeURIComponent(token.id)}`);
