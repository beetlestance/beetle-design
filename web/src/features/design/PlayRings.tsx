/* The rings a flow's steps draw over a live page (usePlayGuide.ts). */
import type { Rect } from '../../../frame/protocol.js';
import { placedAt } from './outline.js';

export function PlayRings({ rings, scale }: { rings: readonly Rect[]; scale: number }) {
  if (rings.length === 0) return null;
  return (
    <div className="dz-overlay" aria-hidden="true">
      {rings.map((rect, i) => (
        <span key={i} className="play-ring" style={placedAt(rect, scale)} />
      ))}
    </div>
  );
}
