/* Which skins a case expects: those its manifest entry names, else every skin. Shared by the
   installation's counts and the page, so both call the same cell missing. */
import type { BundleManifest } from './generated/bundle-manifest.js';

type Manifest = Pick<BundleManifest, 'skins'>;
type CaseEntry = Pick<BundleManifest['cases'][number], 'expectedSkins'>;

/** The skins a case is expected in; a skin it leaves out shows its cells as not captured. */
export function expectedSkinsOf(manifest: Manifest, entry: CaseEntry): Manifest['skins'] {
  const named = entry.expectedSkins;
  if (!named) return manifest.skins;
  const wanted = new Set(named);
  return manifest.skins.filter((skin) => wanted.has(skin.id));
}
