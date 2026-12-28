/* A named version's handoff, as the installation says it: which screens are approved there, and what
   is still open. Asked for with every screen, so the dialog's choice needs no second answer. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { checkDesignHandoffResponse, type DesignHandoffResponse } from '@beetle-design/contracts';
import { getFile, getJson } from '../../../app/api.js';
import { saveFile } from '../../../app/files.js';
import { pathOf } from '../data.js';

export type Handoff = DesignHandoffResponse;
export type HandoffScreen = Handoff['screens'][number];

const handoffPath = (project: string, version: string) => `${pathOf(project)}/versions/${version}/handoff`;

const read = (project: string, version: string) =>
  getJson(`${handoffPath(project, version)}?screens=all`, checkDesignHandoffResponse);

/** For the dialog: read again each time it opens, since decisions and comments may have changed. */
export function useHandoff(project: string, version: string) {
  return useQuery({
    queryKey: ['design-handoff', project, version],
    queryFn: () => read(project, version),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

/** Saves the .zip and answers its name. */
export function useDownload(project: string, version: string) {
  return useMutation({
    mutationFn: async (all: boolean) => {
      const { file, name } = await getFile(`${handoffPath(project, version)}.zip${all ? '?screens=all' : ''}`);
      saveFile(file, name);
      return name;
    },
  });
}
