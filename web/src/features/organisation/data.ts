/* An organisation's people: who they are, adding, changing and removing them. */
import { useQuery } from '@tanstack/react-query';
import {
  checkMemberLookupResponse,
  checkOrganisationMembersResponse,
  type OrganisationMembersResponse,
  type ProjectsResponse,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, sendJson, write } from '../../app/api.js';
import { useProjects } from '../home/useProjects.js';
import { roleNames, type Choice, type ProjectRole } from '../installation/member-data.js';

export type OrganisationMember = OrganisationMembersResponse['members'][number];
export type Project = ProjectsResponse['projects'][number];
/** Each project a role is given on; '' is no role there. */
export type Picks = Record<string, ProjectRole | ''>;
export type ProjectGrant = { id: string; role: ProjectRole };

const base = (organisation: string) => `/organisations/${encodeURIComponent(organisation)}/members`;
const one = (organisation: string, member: string) => `${base(organisation)}/${encodeURIComponent(member)}`;

export const useOrganisationMembers = (organisation: string) =>
  useQuery({
    queryKey: ['organisation-members', organisation],
    queryFn: () => getJson(base(organisation), checkOrganisationMembersResponse),
  });

export function useProjectsOf(organisation: string): readonly Project[] {
  return useProjects().data?.projects.filter((project) => project.organisation === organisation) ?? [];
}

export const grantsOf = (picks: Picks): ProjectGrant[] =>
  Object.entries(picks).flatMap(([id, role]) => (role ? [{ id, role }] : []));

/** Who is added, and as what. An organisation's Admin names them by email. */
export type Addition = ({ id: string } | { email: string }) & { role: Choice; projects?: ProjectGrant[] };

export const addMember = (organisation: string, addition: Addition) => sendJson('POST', base(organisation), addition);

export const changeMember = (
  organisation: string,
  member: string,
  change: { role: Choice; projects?: ProjectGrant[] },
) => sendJson('PUT', one(organisation, member), change);

export const removeMember = (organisation: string, member: string) => deletePath(one(organisation, member));

export async function canBeAdded(organisation: string, email: string): Promise<boolean> {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
    csrf: await csrfToken(),
  };
  return (await write(`${base(organisation)}/lookup`, init, checkMemberLookupResponse)).addable;
}

/** The Projects cell: all of them, with any role of its own, or each chosen project. */
export function projectsText(member: OrganisationMember, projects: readonly Project[]): string {
  if (member.installation) return 'All projects';
  const own = member.projects.map(
    (p) => `${projects.find((found) => found.id === p.id)?.name ?? p.id}: ${roleNames[p.role]}`,
  );
  if (member.role) return ['All projects', ...own].join(' · ');
  return own.length > 0 ? own.join(' · ') : 'No projects';
}
