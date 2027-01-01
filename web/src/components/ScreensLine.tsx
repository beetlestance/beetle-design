/* The side panel's filter, inside its search, and the heading over the list. The filter's menu
   opens beside the panel as Theme's does, by resting on the icon too. Styles: styles/tree.css. */
import { Icon } from './Icon.js';
import { MenuButton, type MenuEntry } from './Menu.js';
import { CHOICE_NAMES, countOf, type Choice, type Reason, type Since, type TreeScreen } from './screenRows.js';

export interface LineProps {
  /** Unfiltered. */
  screens: TreeScreen[];
  choice: Choice;
  onChoice: (choice: Choice) => void;
  /** The choices besides All, in the menu's order. */
  choices: readonly Reason[];
  since?: Since | undefined;
  /** What is filtered; screens, unless said. */
  of?: string | undefined;
}

/** What Changed reads and what is said of it. No number is shown before it is final, and none that
    says nothing differs where not all could be compared. */
function changedSaid(since: Since, count: number) {
  const of = since.said ?? `Changed since ${since.label}`;
  if (since.settling) return { status: '…', hint: `${of}: still comparing` };
  if (since.may) return { status: String(count), hint: `${of}: ${since.may} still being checked` };
  if (!since.unread) return { status: String(count), hint: of };
  return { status: count > 0 ? String(count) : '?', hint: `${of}: some could not be compared` };
}

const HIDES = 'Something changed that cannot be seen in these states';

function saidOf(id: Choice, since: Since | undefined, count: number) {
  if (id === 'changed' && since) return changedSaid(since, count);
  return id === 'hidden' ? { status: String(count), hint: HIDES } : { status: String(count) };
}

/** One row of the menu; none for a choice with nothing, unless it is the chosen one. */
function rowOf(props: LineProps, id: Choice): MenuEntry[] {
  const { screens, choice, since, onChoice } = props;
  const count = countOf(screens, id);
  const said = saidOf(id, since, count);
  if (id !== 'all' && id !== choice && said.status === '0') return [];
  return [{ id, name: CHOICE_NAMES[id], ...said, checked: id === choice, onPick: () => onChoice(id) }];
}

export function FilterButton(props: LineProps) {
  const { choice, choices, of = 'screens' } = props;
  const filtered = choice !== 'all';
  const more = choices.flatMap((id) => rowOf(props, id));
  const entries: MenuEntry[] = [...rowOf(props, 'all'), ...(more.length > 0 ? ['line' as const, ...more] : [])];
  return (
    <MenuButton
      className={filtered ? 'st-filter is-on' : 'st-filter'}
      aria-label={`Filter ${of}: ${CHOICE_NAMES[choice]}`}
      menu={{ label: 'Show', entries, place: 'side' }}
    >
      <Icon name="filter" />
    </MenuButton>
  );
}

/** "Screens" and how many. */
export const ScreensHead = ({ count }: { count: number }) => (
  <div className="st-line is-head">
    <h2>
      Screens <span>{count}</span>
    </h2>
  </div>
);
