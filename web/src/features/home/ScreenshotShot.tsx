/* Only the thumbnail metadata for one case crosses the wire on Home. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkRevisionPreview } from '@beetle-design/contracts';
import { late } from '../../components/pictures.js';
import { getJson } from '../../app/api.js';
import { previewRead } from '../design/backgroundReads.js';
import { useTheme } from '../../components/Theme.js';

export function Thumbnail({ url }: { url: string }) {
  const src = `${url}?skin=${useTheme()}`;
  const [broken, setBroken] = useState<string>();
  if (broken === src) return <span className="home-noshot">Picture could not be read</span>;
  return <img {...late(src)} src={src} alt="" loading="lazy" onError={() => setBroken(src)} />;
}

/** Older servers supply the picture through the metadata endpoint. */
export function ScreenshotShot({ project, revision }: { project: string; revision: string }) {
  const theme = useTheme();
  const [broken, setBroken] = useState<string>();
  const { data, isError } = useQuery({
    queryKey: ['revision-preview', project, revision],
    queryFn: ({ signal }) =>
      previewRead(signal, () =>
        getJson(
          `/projects/${encodeURIComponent(project)}/revisions/${/^[0-9a-f]{32}$/.test(revision) ? revision : 'latest'}/preview`,
          checkRevisionPreview,
          signal,
        ),
      ),
    staleTime: Infinity,
  });
  const tile = data?.tiles.find((t) => t.skin === theme) ?? data?.tiles[0];
  if (isError || (tile && broken === tile.sha256))
    return <span className="home-noshot">Picture could not be read</span>;
  if (!tile) return null;
  return (
    <img
      {...late(`/api/v1/blobs/${tile.sha256}`)}
      src={`/api/v1/blobs/${tile.sha256}`}
      alt={data?.alt ?? ''}
      width={tile.width}
      height={tile.height}
      loading="lazy"
      onError={() => setBroken(tile.sha256)}
    />
  );
}
