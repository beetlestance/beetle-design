/* The line over the side panel's list: "Screens", what it is filtered by, and the filter. Its menu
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
  /** How many wait for the reader is said on the icon. */
  badge?: boolean;
}

/** What Changed reads and what is said of it. No number is shown before it is final, and none that
    says nothing differs where not all could be compared. */
function changedSaid(since: Since, count: number) {
  const of = since.said ?? `Changed since ${since.label}`;
  if (since.settling) return { status: '…', hint: `${of}: still comparing` };
  if (!since.unread) return { status: String(count), hint: of };
  return { status: count > 0 ? String(count) : '?', hint: `${of}: some could not be compared` };
}

/** One row of the menu; none for a choice with nothing, unless it is the chosen one. */
function rowOf(props: LineProps, id: Choice): MenuEntry[] {
  const { screens, choice, since, onChoice } = props;
  const count = countOf(screens, id);
  const said = id === 'changed' && since ? changedSaid(since, count) : { status: String(count) };
  if (id !== 'all' && id !== choice && said.status === '0') return [];
  return [{ id, name: CHOICE_NAMES[id], ...said, checked: id === choice, onPick: () => onChoice(id) }];
}

export function ScreensLine(props: LineProps) {
  const { screens, choice, choices } = props;
  const filtered = choice !== 'all';
  const waiting = props.badge && !filtered ? countOf(screens, 'comment') + countOf(screens, 'fixed') : 0;
  const more = choices.flatMap((id) => rowOf(props, id));
  const entries: MenuEntry[] = [...rowOf(props, 'all'), ...(more.length > 0 ? ['line' as const, ...more] : [])];
  const said = waiting > 0 ? `, ${waiting} with comments to look at` : '';
  return (
    <div className="st-line">
      <h2>
        Screens
        {filtered && <span> · {CHOICE_NAMES[choice]}</span>}
      </h2>
      <MenuButton
        className={filtered ? 'st-filter is-on' : 'st-filter'}
        aria-label={`Filter screens: ${CHOICE_NAMES[choice]}${said}`}
        menu={{ heading: 'Show', entries, place: 'side' }}
      >
        <Icon name="filter" />
        {waiting > 0 && (
          <span className="st-badge" aria-hidden="true">
            {waiting}
          </span>
        )}
      </MenuButton>
    </div>
  );
}
