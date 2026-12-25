/* A card's picture for screenshots: one thumbnail of the newest revision. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkBundleManifest, checkRevisionResponse, type RevisionResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { useTheme } from '../../components/Theme.js';

interface Tile {
  src: string;
  width: number;
  height: number;
  alt: string;
}

/** The first case with a thumbnail: its widest shot, in the skin named like the app's theme if any. */
export function pickTile(answer: RevisionResponse, theme: string): Tile | undefined {
  const manifest = checkBundleManifest(answer.manifest);
  if (!manifest.ok) return undefined;
  const { cases, viewports, shots } = manifest.value;
  const widths = new Map(viewports.map((v) => [v.id, v.width]));
  const thumbnailOf = (file: string) => answer.images[answer.files[file] ?? '']?.thumbnail;
  const first = shots.find((shot) => thumbnailOf(shot.file));
  if (!first) return undefined;
  const score = (shot: (typeof shots)[number]) => (shot.skin === theme ? 1e6 : 0) + (widths.get(shot.viewport) ?? 0);
  const best = shots
    .filter((shot) => shot.case === first.case && thumbnailOf(shot.file))
    .reduce((found, shot) => (score(shot) > score(found) ? shot : found), first);
  const thumbnail = thumbnailOf(best.file) as NonNullable<ReturnType<typeof thumbnailOf>>;
  const alt = cases.find((c) => c.id === best.case)?.title ?? best.case;
  return { src: `/api/v1/blobs/${thumbnail.sha256}`, width: thumbnail.width, height: thumbnail.height, alt };
}

export function ScreenshotShot({ project, revision }: { project: string; revision: string | undefined }) {
  const theme = useTheme();
  const [broken, setBroken] = useState<string>();
  const answer = useQuery({
    queryKey: ['revision', project, revision],
    queryFn: () => getJson(`/projects/${encodeURIComponent(project)}/revisions/latest`, checkRevisionResponse),
    enabled: revision !== undefined,
    staleTime: Infinity,
  });
  const tile = answer.data ? pickTile(answer.data, theme) : undefined;
  if (answer.isError || (tile && broken === tile.src))
    return <span className="home-noshot">Picture could not be read</span>;
  if (!tile) return null;
  return <img {...tile} alt={tile.alt} loading="lazy" onError={() => setBroken(tile.src)} />;
}
