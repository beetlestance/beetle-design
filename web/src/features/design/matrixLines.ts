/* The same row window includes section headings and implementation-only states. */
import type { Group, Unit } from '../sides/pairing.js';
import type { ScreenDef, StateDef } from './model.js';

export type Line = { key: string; estimate: number } &
  /** A named group of screens begins; `next` where something is listed above it. */
  (
    | { kind: 'group'; name: string; next: boolean }
    | { kind: 'heading'; screen: ScreenDef }
    | { kind: 'state'; screen: ScreenDef; state: StateDef }
    | { kind: 'extra'; group: Group }
    | { kind: 'absent'; group: Group; unit: Unit }
  );

export function linesOf(screens: ScreenDef[], groups: Group[], includeExtra: boolean) {
  const lines: Line[] = [];
  const byId = new Map(groups.map((g) => [g.id, g]));
  function missing(group: Group | undefined) {
    if (!group) return;
    for (const unit of group.units)
      if (unit.ref === undefined)
        lines.push({ kind: 'absent', key: 'absent/' + group.id + '/' + unit.key, estimate: 166, group, unit });
  }
  let group: string | undefined;
  for (const screen of screens) {
    if (screen.group !== undefined && screen.group !== group) {
      const next = lines.length > 0;
      lines.push({ kind: 'group', key: 'group/' + screen.id, estimate: next ? 40 : 28, name: screen.group, next });
    }
    group = screen.group;
    lines.push({ kind: 'heading', key: 'heading/' + screen.id, estimate: 56, screen });
    for (const state of screen.states)
      lines.push({ kind: 'state', key: 'state/' + screen.id + '/' + state.id, estimate: 166, screen, state });
    missing(byId.get(screen.id));
  }
  if (includeExtra)
    for (const group of groups)
      if (!group.designed) {
        lines.push({ kind: 'extra', key: 'extra/' + group.id, estimate: 56, group });
        missing(group);
      }
  return lines;
}
