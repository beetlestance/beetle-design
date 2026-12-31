/* People and their roles: the reads and wording that Installation's Members and an organisation's
   screen share, and one change to who may do what. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { checkMembersResponse, type MembersResponse } from '@beetle-design/contracts';
import { ApiError, getJson, unconfirmedWrite } from '../../app/api.js';

export type Member = MembersResponse['members'][number];
export type ProjectRole = NonNullable<Member['organisations'][number]['role']>;
/** A role on every project of an organisation, or only chosen projects. */
export type Choice = ProjectRole | 'chosen';

export const useMembers = () =>
  useQuery({ queryKey: ['members'], queryFn: () => getJson('/members', checkMembersResponse) });

export const roleNames: Record<ProjectRole, string> = { admin: 'Admin', reviewer: 'Reviewer', viewer: 'Viewer' };

export const roleHelp: Record<ProjectRole, string> = {
  admin: 'Also projects, uploads and this organisation’s people',
  reviewer: 'Comment, resolve, reopen and decide',
  viewer: 'Read and export comments',
};

export const memberLabel = (member: { name: string | null; email: string | null }) =>
  member.name ?? member.email ?? 'Member';

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** "Today, 09:40", "Yesterday, 18:02", else the date; "Never" before a first sign-in. */
export function when(at: string | null): string {
  if (!at) return 'Never';
  const date = new Date(at);
  const yesterday = new Date(Date.now() - 24 * 3_600_000);
  if (date.toDateString() === new Date().toDateString()) return `Today, ${clock.format(date)}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${clock.format(date)}`;
  return day.format(date);
}

/** A person's role in one of their organisations. */
export const organisationRole = ({ role }: Member['organisations'][number]) =>
  role ? roleNames[role] : 'chosen projects';

/** A person's roles, organisation by organisation. */
export const organisationsText = (member: Pick<Member, 'organisations'>) =>
  member.organisations.map((o) => `${o.name}: ${organisationRole(o)}`).join(' · ');

export const problemOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Beetle Design is not answering.';

export const writeProblem = (error: unknown) =>
  unconfirmedWrite(error)
    ? 'Could not confirm the change. Check the latest list before trying again.'
    : problemOf(error);

const stale = ['members', 'organisation-members', 'organisations', 'audit', 'session'];

/** One change to who may do what: every list that shows access is read again after it. */
export function useAccessChange<Input>(change: (input: Input) => Promise<string>) {
  const client = useQueryClient();
  const [done, setDone] = useState('');
  const mutation = useMutation({
    mutationFn: change,
    onMutate: () => setDone(''),
    onSuccess: setDone,
    onSettled: () => Promise.all(stale.map((key) => client.invalidateQueries({ queryKey: [key] }))),
  });
  return {
    run: mutation.mutateAsync,
    busy: mutation.isPending,
    done,
    problem: mutation.error ? writeProblem(mutation.error) : '',
    reset: mutation.reset,
  };
}
