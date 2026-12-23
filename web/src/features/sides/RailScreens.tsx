/* The other screens, in the narrow layout's States sheet: there the toggle has the path's room. */
import { useSides } from './context.js';
import type { Group } from './pairing.js';
import { StateRow } from './StateRow.js';

export function RailScreens({ current, onPick }: { current: string | undefined; onPick: (group: Group) => void }) {
  const { side, pairing } = useSides();
  const others = pairing?.groups.filter((g) => g.id !== current) ?? [];
  if (others.length === 0) return null;
  const lacks = (g: Group) => (side === 'design' ? !g.designed : !g.units.some((u) => u.item));
  const note = side === 'design' ? 'not in the design' : 'not implemented';
  return (
    <div className="sd-screens">
      <h2>Other screens</h2>
      <ul>
        {others.map((group) => (
          <StateRow
            key={group.id}
            title={group.title}
            current={false}
            mark="dz-mark"
            note={lacks(group) ? note : undefined}
            onPick={() => onPick(group)}
          />
        ))}
      </ul>
    </div>
  );
}
