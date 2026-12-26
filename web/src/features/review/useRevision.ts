import { useQuery } from '@tanstack/react-query';
import { checkBundleManifest, checkRevisionResponse } from '@beetle-design/contracts';
import { ApiError, getJson } from '../../app/api.js';
import { buildModel, type ReviewModel } from './model.js';

/** One revision (an id or `latest`) as a review model. The manifest passed its check at seal and
    is checked again here: nothing unchecked reaches a view. */
export async function loadRevision(project: string, revision: string, signal?: AbortSignal): Promise<ReviewModel> {
  const response = await getJson(
    `/projects/${encodeURIComponent(project)}/revisions/${encodeURIComponent(revision)}`,
    checkRevisionResponse,
    signal,
  );
  const manifest = checkBundleManifest(response.manifest);
  if (!manifest.ok)
    throw new ApiError('bad_response', `The installation sent an unexpected manifest: ${manifest.errors[0] ?? ''}`);
  return buildModel(response, manifest.value);
}

export function useRevision(project: string, revision: string, enabled = true) {
  return useQuery({
    queryKey: ['revision', project, revision],
    queryFn: ({ signal }) => loadRevision(project, revision, signal),
    gcTime: 60_000,
    enabled,
    // A revision never changes; `latest` is asked again when the window regains focus.
    staleTime: revision === 'latest' ? 5_000 : Infinity,
  });
}
