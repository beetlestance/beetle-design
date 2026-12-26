/* Beside the sizes: the screen as picked, or under a condition. */
import { Icon } from '../../../components/Icon.js';
import { MenuButton } from '../../../components/Menu.js';
import { useQueryChange } from '../view.js';
import type { ConditionId } from '../breaking/findings.js';
import { conditionChoices } from './link.js';
import type { Design } from '../model.js';

export function ConditionMenu(props: { design: Design; picked: number; condition: ConditionId | undefined }) {
  const { design, picked, condition } = props;
  const [, change] = useQueryChange();
  const choices = [{ id: undefined, label: `As picked, ${picked} px` }, ...conditionChoices(design)];
  const entries = choices.map((c) => ({
    id: c.id ?? 'picked',
    name: c.label,
    checked: c.id === condition,
    onPick: () => change({ at: c.id }),
  }));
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
