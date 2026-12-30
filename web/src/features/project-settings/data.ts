/* A project's settings: reading them, and one change at a time. A change answers with the settings
   as they are then, and what shows the name or the text size is read again. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkProjectSettingsResponse,
  type ProjectSettingsRequest,
  type ProjectSettingsResponse,
} from '@beetle-design/contracts';
import { csrfToken, getJson, write } from '../../app/api.js';

export type ProjectSettings = ProjectSettingsResponse;

const pathOf = (project: string) => `/projects/${encodeURIComponent(project)}/settings`;
const keyOf = (project: string) => ['project-settings', project];

export const useProjectSettings = (project: string) =>
  useQuery({
    queryKey: keyOf(project),
    queryFn: ({ signal }) => getJson(pathOf(project), checkProjectSettingsResponse, signal),
  });

export function useSettingsChange(project: string) {
  const client = useQueryClient();
  return useMutation({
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
    onSuccess: async (settings) => {
      client.setQueryData(keyOf(project), settings);
      const stale = ['projects', 'design', 'revision', 'revisions', 'sides', 'activity', 'audit'];
      await Promise.all(stale.map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
}
