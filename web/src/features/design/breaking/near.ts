/* Which field is at, or around, a broken element. */
import { anchorKey, type Anchor } from '../../../../frame/protocol.js';
import type { ScreenContent } from './screen.js';

const FAR = 1000;

/** How many elements lie between a field's text and this one; `FAR` when it is not inside it. */
export function depthIn(content: ScreenContent, field: string, anchor: Anchor): number {
  const wanted = anchorKey(anchor);
  const depths = (content.at.get(field) ?? []).map((chain) => chain.findIndex((a) => anchorKey(a) === wanted));
  return Math.min(FAR, ...depths.filter((d) => d >= 0));
}

/** Smaller is nearer: inside the first element of the finding, then inside the other. */
export function nearness(content: ScreenContent, field: string, anchors: readonly Anchor[]): number {
  return Math.min(FAR * 3, ...anchors.map((anchor, i) => i * FAR + depthIn(content, field, anchor)));
}

/** The field whose text is in this element, or just inside it. */
export function fieldOn(content: ScreenContent, anchor: Anchor | undefined, most = FAR - 1): string | undefined {
  if (!anchor) return undefined;
  const found = content.fields
    .filter((f) => f.kind !== 'list')
    .map((f) => ({ name: f.name, depth: depthIn(content, f.name, anchor), copy: f.copy }))
    .filter((f) => f.depth <= most)
    .sort((a, b) => a.depth - b.depth || Number(a.copy) - Number(b.copy));
  return found[0]?.name;
}
