import type { Design, ScreenDef, StateDef } from './model.js';
import { pathOf } from './data.js';

type Target = { screen: ScreenDef; state: StateDef; profile: string; skin: string; viewport: { id: string } };

export function previewPath(project: string, version: string, skin: string) {
  return (
    '/api/v1' +
    pathOf(project) +
    '/versions/' +
    encodeURIComponent(version) +
    '/preview?' +
    new URLSearchParams({ skin })
  );
}

export function screenPreview(design: Design, at: Target) {
  if (!design.project) return;
  const query = new URLSearchParams({
    screen: at.screen.id,
    state: at.state.id,
    profile: at.profile,
    viewport: at.viewport.id,
  });
  if (design.direction) query.set('direction', design.direction);
  return previewPath(design.project, design.versionId, at.skin) + '&' + query;
}

/** The renderer keeps every picture at this width: one address, so the browser asks for it once. */
const KEPT = 640;

// Round up so dragging a panel doesn't request one derivative per pixel.
export function sized(path: string, width: number, max = 9999) {
  const pixels = Math.ceil((width * Math.min(window.devicePixelRatio || 1, 2)) / 128) * 128;
  return path + '&width=' + Math.min(Math.max(KEPT, pixels), max, 9999);
}
