/* Board exports: PNGs named by the slug of the case's Board column ("Run result / Failed" →
   run-result-failed.png), the rules of Beetle Lab's web/visual/gallery.mjs. */

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** File names to try, best first: a device board ("phone-overview") before the desktop one. */
export function boardCandidates(board: string, caseId: string, viewport: string): string[] {
  if (!board) return [];
  const first = board.split(' + ')[0] ?? board;
  const base = first.includes('…')
    ? [`${slug(first.replace('…', ''))}-${caseId.split('-').slice(-1)[0] ?? ''}`, slug(first.replace('…', ''))]
    : [slug(first)];
  const device = viewport === 'desktop' ? [] : base.map((name) => `${viewport}-${name}`);
  return [...device, ...base].flatMap((name) => [`${name}.png`, `board-${name}.png`]);
}
