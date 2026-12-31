/* A project's settings: reading them, and one change at a time. A change answers with the settings
   as they are then, and what shows the name or the text size is read again. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkProjectSettingsResponse,
  type ProjectSettingsRequest,
  type ProjectSettingsResponse,
} from '@beetle-design/contracts';
import { csrfToken, getJson, unconfirmedWrite, write } from '../../app/api.js';
import { problemOf } from '../installation/member-data.js';

export type ProjectSettings = ProjectSettingsResponse;

const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}/settings`;
const keyOf = (project: string) => ['project-settings', project];

export const useProjectSettings = (project: string) =>
  useQuery({
    queryKey: keyOf(project),
    queryFn: ({ signal }) => getJson(pathOf(project), checkProjectSettingsResponse, signal),
  });

export const settingsProblem = (error: Error) =>
  unconfirmedWrite(error)
    ? 'Could not confirm the change. Check the project settings before saving again.'
    : `Not saved: ${problemOf(error)}`;

export function useSettingsChange(project: string) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: `project-settings:${project}` },
    mutationFn: async (change: ProjectSettingsRequest) =>
      write(
        pathOf(project),
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          csrf: await csrfToken(),
          body: JSON.stringify(change),
        },
        checkProjectSettingsResponse,
      ),
    onSettled: async (settings, error) => {
      if (settings) client.setQueryData(keyOf(project), settings);
      else if (unconfirmedWrite(error)) void client.invalidateQueries({ queryKey: keyOf(project) });
      else return;
      const stale = ['projects', 'design', 'revision', 'revisions', 'sides', 'activity', 'audit'];
      await Promise.all(stale.map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
}
