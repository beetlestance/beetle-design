/* A named version's handoff, as the installation says it: which screens are approved there, and what
   is still open. Asked for with every screen, so the dialog's choice needs no second answer. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { checkDesignHandoffResponse, type DesignDecision, type DesignHandoffResponse } from '@beetle-design/contracts';
import { getFile, getJson } from '../../../app/api.js';
import { saveFile } from '../../../app/files.js';
import { pathOf } from '../data.js';
import type { Version } from '../versions.js';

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

/** What changed for a screen since it was approved, on a named version after that one. The decision is
    in the key: a new one is asked about again, and nothing else changes the answer. */
export function useChangedSince(project: string, version: Version, decision: DesignDecision | undefined) {
  const asks = version.name !== null && decision?.decision === 'approved' && decision.version !== version.id;
  const { data } = useQuery({
    queryKey: ['design-handoff', project, version.id, decision?.screen, decision?.version],
    queryFn: () => read(project, version.id),
    enabled: asks,
    staleTime: Infinity,
  });
  if (!asks) return undefined;
  return data?.screens.find((s) => s.id === decision.screen)?.changed;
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
