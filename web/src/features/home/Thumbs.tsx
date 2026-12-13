import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkBundleManifest, checkRevisionResponse, type RevisionResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';

interface Tile {
  key: string;
  src: string;
  width: number;
  height: number;
  alt: string;
}

const strip = 3;

/** The first shot of each of the first three cases that have a thumbnail, in manifest order. */
export function pickTiles(answer: RevisionResponse): Tile[] | undefined {
  const manifest = checkBundleManifest(answer.manifest);
  if (!manifest.ok) return undefined;
  const titles = new Map(manifest.value.cases.map((c) => [c.id, c.title]));
  const viewports = new Map(manifest.value.viewports.map((v) => [v.id, v.label]));
  const tiles: Tile[] = [];
  const seen = new Set<string>();
  for (const shot of manifest.value.shots) {
    const sha = answer.files[shot.file];
    const thumbnail = sha ? answer.images[sha]?.thumbnail : undefined;
    if (seen.has(shot.case) || !thumbnail) continue;
    seen.add(shot.case);
    const alt = `${titles.get(shot.case) ?? shot.case}, ${viewports.get(shot.viewport) ?? shot.viewport}`;
    tiles.push({ key: shot.id, src: `/api/v1/blobs/${thumbnail.sha256}`, ...thumbnail, alt });
    if (tiles.length === strip) break;
  }
  return tiles;
}

function Thumb({ tile }: { tile: Tile }) {
  const [broken, setBroken] = useState(false);
  if (broken) return <span className="hp-thumb is-broken">Image could not be read</span>;
  return (
    <span className="hp-thumb">
      <img
        src={tile.src}
        width={tile.width}
        height={tile.height}
        alt={tile.alt}
        loading="lazy"
        onError={() => setBroken(true)}
      />
    </span>
  );
}

const empty = (count: number) =>
  Array.from({ length: count }, (_, index) => <span key={`empty-${index}`} className="hp-thumb is-empty" />);

/** A strip of three thumbnails from the project's latest revision. Each tile is the surround
    colour until its image arrives; a slot with no shot is an outline. */
export function Thumbs({ project, revision }: { project: string; revision: string | undefined }) {
  const answer = useQuery({
    queryKey: ['revision', project, revision],
    queryFn: () => getJson(`/projects/${encodeURIComponent(project)}/revisions/latest`, checkRevisionResponse),
    enabled: revision !== undefined,
    staleTime: Infinity,
  });
  const tiles = answer.data ? pickTiles(answer.data) : [];
  if (answer.isError || tiles === undefined)
    return <div className="hp-thumbs is-failed">Thumbnails could not be loaded</div>;
  return (
    <div className="hp-thumbs">
      {tiles.map((tile) => (
        <Thumb key={tile.key} tile={tile} />
      ))}
      {empty(strip - tiles.length)}
    </div>
  );
}
