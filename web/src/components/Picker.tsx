/* A drop button: what is chosen, and the menu of choices. */
import { Icon } from './Icon.js';
import { MenuButton } from './Menu.js';

export interface Option<T extends string> {
  value: T;
  name: string;
  help?: string;
  /** Why it cannot be chosen. */
  off?: string | undefined;
  /** The same in a few words, read on the row itself. */
  offStatus?: string | undefined;
}

interface Props<T extends string> {
  /** What is being chosen, for the button's accessible name. */
  label: string;
  /** The menu's grey heading, where the label says more than it names. */
  heading?: string | undefined;
  value: T;
  options: readonly Option<T>[];
  onPick: (value: T, button: HTMLElement) => void;
  className?: string | undefined;
}

export function Picker<T extends string>(props: Props<T>) {
  const { label, value, options, onPick, className, heading = label } = props;
  const current = options.find((option) => option.value === value)?.name ?? value;
  const entries = options.map((option) => ({
    id: option.value,
    name: option.name,
    hint: option.help,
    off: option.off,
    status: option.off === undefined ? undefined : option.offStatus,
    checked: option.value === value,
    onPick: (button: HTMLElement) => {
      if (option.value !== value) onPick(option.value, button);
    },
  }));
  return (
    <span className="ac-pick">
      <MenuButton
        className={`btn ghost ac-drop${className ? ` ${className}` : ''}`}
        aria-label={`${label}: ${current}`}
        menu={{ heading, label, entries }}
      >
        <span>{current}</span>
        <Icon name="down" />
      </MenuButton>
    </span>
  );
}
