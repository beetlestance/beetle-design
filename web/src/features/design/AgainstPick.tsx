/* The earlier version a design is compared with, in the path after the version shown: a menu of the
   named versions before it, then Stop comparing. */
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { useQueryChange, type Change } from './view.js';
import { labelOfId } from './versions.js';
import type { Workspace } from './workspace.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });

/** What stopping takes out of the link. The Changes tab goes with the comparison; another stays. */
export const stopComparing = (params: URLSearchParams): Change => ({
  against: undefined,
  sel: undefined,
  way: undefined,
  ...(params.get('panel') === 'changes' ? { panel: undefined } : {}),
});

export function AgainstPick({ workspace, against }: { workspace: Workspace; against: string }) {
  const [params, change] = useQueryChange();
  const { versions } = workspace.answer;
  const label = labelOfId(versions, against);
  const earlier = versions.filter((v) => v.name !== null && v.seq < workspace.version.seq);
  const entries: MenuEntry[] = earlier.map((v) => ({
    id: v.id,
    name: labelOfId(versions, v.id),
    status: day.format(new Date(v.createdAt)),
    checked: v.id === against,
    onPick: () => change({ against: v.id, sel: undefined }, false),
  }));
  entries.push('line', { id: ' stop', name: 'Stop comparing', onPick: () => change(stopComparing(params)) });
  return (
    <>
      <span className="cmp-vs" aria-hidden="true">
        vs
      </span>
      <span className="dz-pickwrap">
        <MenuButton
          className="dz-pick"
          aria-label={`vs ${label}: comparing, change or stop`}
          hover="Compare with: change or stop comparing"
          menu={{ heading: 'Compare with', entries }}
        >
          {label}
          <Icon name="down" />
        </MenuButton>
      </span>
    </>
  );
}
