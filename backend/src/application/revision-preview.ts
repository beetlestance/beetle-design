import { checkBundleManifest, type RevisionPreview } from '@beetle-design/contracts';
import type { RevisionView } from './open-revision.js';

/** Keep the first case with a picture and the widest viewport in each skin, widest overall first. */
export function revisionPreview({ manifest, images, files }: RevisionView): RevisionPreview | undefined {
  const parsed = checkBundleManifest(manifest);
  if (!parsed.ok) return undefined;
  const { cases, viewports, shots } = parsed.value;
  const widths = new Map(viewports.map((v) => [v.id, v.width]));
  const best = new Map<string, { width: number; index: number; tile: RevisionPreview['tiles'][number] }>();
  const thumbnail = (file: string) => images[files[file] ?? '']?.thumbnail;
  const first = shots.find((shot) => thumbnail(shot.file))?.case;
  const title = () => cases.find((c) => c.id === first)?.title ?? first ?? '';
  for (const [index, shot] of shots.entries()) {
    if (first !== shot.case) continue;
    const tile = thumbnail(shot.file);
    if (!tile) continue;
    const width = widths.get(shot.viewport) ?? 0;
    if (width > (best.get(shot.skin)?.width ?? -1))
      best.set(shot.skin, { width, index, tile: { ...tile, skin: shot.skin } });
  }
  return {
    alt: title(),
    tiles: [...best.values()].sort((a, b) => b.width - a.width || a.index - b.index).map((v) => v.tile),
  };
}
