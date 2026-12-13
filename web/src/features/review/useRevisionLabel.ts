import { useQuery } from '@tanstack/react-query';
import { checkRevisionResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import type { ReviewModel } from './model.js';

/** The short form of a revision id, shown while its label loads or when it is unknown. */
export const shortId = (id: string) => id.slice(0, 8);

/** The bundle's label for a revision the review names by id. The revision on screen answers at
    once; another is asked of the installation once, and a revision it does not know shows its
    short id. */
export function useRevisionLabel(model: ReviewModel, id: string): string {
  const here = id === model.revision.id;
  const other = useQuery({
    queryKey: ['revision-label', model.project.id, id],
    queryFn: () =>
      getJson(
        `/projects/${encodeURIComponent(model.project.id)}/revisions/${encodeURIComponent(id)}`,
        checkRevisionResponse,
      ).then((response) => response.revision.label),
    enabled: !here,
    staleTime: Infinity,
    retry: false,
  });
  if (here) return model.revision.label;
  return other.data ?? shortId(id);
}
