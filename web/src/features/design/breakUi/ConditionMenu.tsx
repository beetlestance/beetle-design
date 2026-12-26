/* Beside the sizes: the screen as picked, or under conditions. The same ones as in the Content
   menu. */
import { Icon } from '../../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../../components/Menu.js';
import { useQueryChange } from '../view.js';
import type { ConditionId } from '../breaking/findings.js';
import { conditionChoices, toggled } from './link.js';
import type { Design } from '../model.js';

export function ConditionMenu(props: { design: Design; picked: number; on: readonly ConditionId[] }) {
  const { design, picked, on } = props;
  const [, change] = useQueryChange();
  const entries: MenuEntry[] = [
    {
      id: 'picked',
      name: `As picked, ${picked} px`,
      checked: on.length === 0,
      onPick: () => change({ at: undefined }),
    },
    ...conditionChoices(design).map((c) => ({
      id: c.id,
      name: c.label,
      checked: on.includes(c.id),
      toggle: true,
      stays: true,
      onPick: () => change(toggled(on, c.id)),
    })),
  ];
  return (
    <MenuButton
      className="icon-btn bk-condbtn"
      aria-label="Look at it"
      hover="Look at it another way"
      menu={{ heading: 'Look at it', entries, place: 'above' }}
    >
      <Icon name="down" />
    </MenuButton>
  );
}
