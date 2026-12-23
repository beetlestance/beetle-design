/* The Members tab's reads, writes and wording (decision 022, stage 3): people and invited emails,
   and the access rules that say who else may sign in. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  checkAccessRuleRemovalResponse,
  checkAccessRulesResponse,
  checkMemberRemovalResponse,
  checkMembersResponse,
  type AccessRulesResponse,
  type MembersResponse,
  type ProjectsResponse,
} from '@beetle-design/contracts';
import { ApiError, csrfToken, getJson, write } from '../../app/api.js';

export type Member = MembersResponse['members'][number];
export type Rule = AccessRulesResponse['rules'][number];
export type Project = ProjectsResponse['projects'][number];
export type ProjectRole = Exclude<NonNullable<Member['role']>, 'owner'>;
/** What the role picker offers: a role on every project, or only chosen projects. */
export type Choice = ProjectRole | 'chosen';

export const useMembers = () =>
  useQuery({ queryKey: ['members'], queryFn: () => getJson('/members', checkMembersResponse) });

export const useRules = () =>
  useQuery({ queryKey: ['access-rules'], queryFn: () => getJson('/access-rules', checkAccessRulesResponse) });

export const roleNames: Record<ProjectRole, string> = { admin: 'Admin', reviewer: 'Reviewer', viewer: 'Viewer' };

export const choices: { value: Choice; name: string; help: string }[] = [
  { value: 'admin', name: 'Admin', help: 'Judge, upload, import and edit designs; settings, members and audit' },
  { value: 'reviewer', name: 'Reviewer', help: 'Comment, resolve, reopen and decide' },
  { value: 'viewer', name: 'Viewer', help: 'Read and export comments' },
  { value: 'chosen', name: 'Chosen projects', help: 'No access except the projects you pick' },
];

export const choiceOf = (member: Member): Choice => (member.role && member.role !== 'owner' ? member.role : 'chosen');

/** An Admin of the installation or of any project: only the Owner changes them. */
export const holdsAdmin = (member: Member) =>
  member.role === 'admin' || member.projects.some((project) => project.role === 'admin');

export const memberLabel = (member: Member) => member.name ?? member.email ?? 'Member';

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

export const nameOfProject = (projects: readonly Project[], id: string) =>
  projects.find((project) => project.id === id)?.name ?? id;

/** The Projects cell: "All projects", with any higher role on a project, or each chosen project. */
export function projectsText(member: Member, projects: readonly Project[]): string {
  const own = member.projects.map(
    (p) => `${nameOfProject(projects, p.id)}: ${p.role === 'none' ? 'no access' : roleNames[p.role]}`,
  );
  if (member.role === 'owner' || member.role === 'admin') return 'All projects';
  if (member.role) return ['All projects', ...own].join(' · ');
  return own.length > 0 ? own.join(' · ') : 'No projects';
}

export const problemOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Beetle Design is not answering.';

/** One change to who may do what: every list that shows access is read again after it. */
export function useAccessChange<Input>(change: (input: Input) => Promise<string>) {
  const client = useQueryClient();
  const [done, setDone] = useState('');
  const mutation = useMutation({
    mutationFn: change,
    onMutate: () => setDone(''),
    onSuccess: setDone,
    onSettled: () =>
      Promise.all(
        ['members', 'access-rules', 'audit', 'session'].map((key) => client.invalidateQueries({ queryKey: [key] })),
      ),
  });
  return {
    run: mutation.mutateAsync,
    busy: mutation.isPending,
    done,
    problem: mutation.error ? problemOf(mutation.error) : '',
    reset: mutation.reset,
  };
}

const signedOut = (n: number) => (n > 0 ? ` ${plural(n, 'browser was', 'browsers were')} signed out.` : '');

export async function removeMember(member: Member): Promise<string> {
  const init = { method: 'DELETE', csrf: await csrfToken() };
  const path = `/members/${encodeURIComponent(member.id)}`;
  const { sessionsEnded, blocked } = await write(path, init, checkMemberRemovalResponse);
  const note = blocked ? ' A domain still admits them, so they are blocked until allowed again.' : '';
  return `Removed ${memberLabel(member)}.${signedOut(sessionsEnded)}${note}`;
}

export async function removeRule(rule: Rule): Promise<string> {
  const init = { method: 'DELETE', csrf: await csrfToken() };
  const path = `/access-rules/${encodeURIComponent(rule.id)}`;
  const { sessionsEnded } = await write(path, init, checkAccessRuleRemovalResponse);
  return `Removed @${rule.value}.${signedOut(sessionsEnded)}`;
}
