/* The side panel of a review screen: its selects, the Screens line with its filter, the search, and
   every screen
   with its states. The screen on view is open; a press on an open one folds it, and on any other goes
   to it. Rows carry a status
   mark, why they are listed and the number of open comments. Styles: styles/tree.css. */
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';
import { Message } from './Message.js';
import {
  byPart,
  filtered,
  MARK_WORDS,
  NOTHING_SAID,
  pickChoice,
  searched,
  searchedParts,
  type Choice,
  type PartGroup,
  type PartRow,
  type Since,
  type TreeMark,
  type TreeScreen,
  type TreeState,
} from './screenRows.js';
import { PartGroups } from './PartGroups.js';
import { RailSections, type RailSection } from './RailSections.js';
import { ScreenGroups } from './ScreenGroups.js';
import { FilterButton, ScreensLine, ScreensName, type LineProps } from './ScreensLine.js';
import { StateSteps, type Steps } from './StateSteps.js';

/** `said` when the row's own words already say it. */
function Mark({ mark, said }: { mark: TreeMark | undefined; said?: boolean | undefined }) {
  if (!mark || mark === 'none') return null;
  return (
    <>
      <span className={`crumb-mark is-${mark === 'fail' ? 'changes' : mark}`} aria-hidden="true" />
      {!said && <span className="sr-only">, {MARK_WORDS[mark]}</span>}
    </>
  );
}

const Count = ({ n }: { n: number | undefined }) =>
  n ? (
    <span className="st-count">
      {n}
      <span className="sr-only"> open</span>
    </span>
  ) : null;

export function StateRow({ state }: { state: TreeState }) {
  return (
    <li>
      <button
        type="button"
        className="dz-st st-row"
        aria-current={state.current}
        onClick={state.onPick}
        {...(state.hint && tip(state.hint))}
      >
        <Mark mark={state.mark ?? 'none'} said={state.unsaid || state.note?.startsWith(state.mark ?? 'none')} />
        <span className="dz-stname">{state.title}</span>
        {state.note && <span className="dz-fails">{state.note}</span>}
        <Count n={state.count} />
      </button>
    </li>
  );
}

/** What a screen's row says after its name: its states say it once they show. */
function ScreenSaid({ screen: { open, noted, note, mark, count } }: { screen: TreeScreen }) {
  return (
    <>
      {note && (!open || noted) && <span className="dz-fails">{note}</span>}
      {!open && (
        <>
          <Mark mark={mark} />
          <Count n={count} />
        </>
      )}
    </>
  );
}

/** The state on view shows on the screen's own row where its states do not. */
const holdsCurrent = ({ open, folded, states }: Row) =>
  folded ? states.some((s) => s.current) : open && states.length === 0;

function Screen({ screen, onPress }: { screen: Row; onPress: () => void }) {
  return (
    <li>
      <button
        type="button"
        className="st-screen st-row"
        aria-expanded={screen.open}
        aria-current={holdsCurrent(screen)}
        onClick={onPress}
      >
        <span className="st-chev">
          <Icon name="next" />
        </span>
        <span className="dz-stname">{screen.title}</span>
        {screen.tag && <span className="st-tag">{screen.tag}</span>}
        {screen.picked && (
          <span className="st-picked">
            <Icon name="approve" />
            <span className="sr-only">, picked</span>
          </span>
        )}
        <ScreenSaid screen={screen} />
      </button>
      {screen.open && screen.states.length > 0 && (
        <ul>
          {screen.states.map((s) => (
            <StateRow key={s.key} state={s} />
          ))}
        </ul>
      )}
    </li>
  );
}

type Row = TreeScreen & { folded?: boolean };

/** The screens the reader folded. Another place on view, choice or search opens them again. */
function useFolds(all: TreeScreen[], choice: Choice, query: string) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const states = all.flatMap((s) => s.states.map((x) => ({ id: `${s.id}/${x.key}`, current: x.current })));
  const here = states.find((s) => s.current)?.id;
  useEffect(() => setFolded(new Set()), [here, choice, query]);
  const toggle = (id: string) =>
    setFolded((was) => new Set(was.has(id) ? [...was].filter((x) => x !== id) : [...was, id]));
  const rowOf = (screen: TreeScreen): Row =>
    screen.open && folded.has(screen.id) ? { ...screen, open: false, folded: true } : screen;
  /** A press folds or opens a screen that shows its states; any other is gone to. */
  const press = (screen: TreeScreen) => (screen.open && screen.states.length > 0 ? toggle(screen.id) : screen.onPick());
  return { rowOf, press };
}

type Folds = ReturnType<typeof useFolds>;

function List(props: {
  screens: TreeScreen[];
  parts: PartGroup[];
  folds: Folds;
  empty: string | undefined;
  of: string;
  cut: string;
}) {
  const { screens, parts, folds, empty, of, cut } = props;
  const row = (s: TreeScreen) => <Screen key={s.id} screen={folds.rowOf(s)} onPress={() => folds.press(s)} />;
  return (
    <>
      <ScreenGroups {...{ of, screens, cut, row }} lead={<PartGroups groups={parts} row={row} />} />
      {screens.length === 0 && parts.length === 0 && empty && (
        <Message small>
          <p>{empty}</p>
        </Message>
      )}
    </>
  );
}

/** Finds a row by name in what is listed: Enter goes to the first, Escape clears. */
export function Search(props: {
  query: string;
  onQuery: (query: string) => void;
  first: (() => void) | undefined;
  label: string;
  placeholder: string;
}) {
  const { query, onQuery, first, label, placeholder } = props;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && query.trim()) first?.();
    if (event.key !== 'Escape' || !query) return;
    event.preventDefault();
    event.stopPropagation();
    onQuery('');
  };
  return (
    <input
      type="search"
      className="mx-search st-search"
      aria-label={label}
      placeholder={placeholder}
      maxLength={200}
      value={query}
      onChange={(event) => onQuery(event.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

/** What an empty list says; nothing while All has nothing to list. */
export function emptySaid(query: string, choice: Choice, since: Since | undefined, what = 'screen or state') {
  if (query.trim()) return `No ${what} is named “${query.trim()}”${choice === 'all' ? '' : ' here'}.`;
  if (choice === 'all') return undefined;
  return choice === 'changed' && since?.settling ? 'Still comparing…' : NOTHING_SAID[choice];
}

/** Sections that fold the screens' list, where there is more than it to list. */
export interface Folding {
  open: string;
  onOpen: (id: string) => void;
  /** Those after Screens. */
  others: RailSection[];
}

/** What the search leaves of the screens and of the parts' rows. */
function shownOf(listed: TreeScreen[], parts: PartRow[] = [], query = '') {
  const { groups, rest } = byPart(listed, parts);
  return [searched(rest, query), searchedParts(groups, query)] as const;
}

export function ScreenTree(
  props: LineProps & {
    sections?: Folding | undefined;
    /** Rows above the screens, for states one part alone changed. */
    parts?: PartRow[] | undefined;
    /** Whose folded groups are kept: the project. */
    of?: string | undefined;
    /** Above the Screens line. */
    selects: ReactNode;
    /** Under the list. */
    foot?: ReactNode;
    /** At the very foot: previous and next. */
    steps?: Steps | undefined;
  },
) {
  const { screens, choice, since, selects, foot, steps, onChoice, sections, of = '' } = props;
  const [query, setQuery] = useState('');
  const folds = useFolds(screens, choice, query);
  const listed = filtered(screens, choice);
  const [found, foundParts] = shownOf(listed, props.parts, query);
  const line = {
    ...props,
    onChoice: (to: Choice) => {
      // First, as the choice may go to another page.
      if (sections && sections.open !== 'screens') sections.onOpen('screens');
      pickChoice(screens, to, onChoice);
    },
  };
  const list = (
    <>
      <Search
        query={query}
        onQuery={setQuery}
        first={foundParts[0]?.onPick ?? (found[0]?.states[0] ?? found[0])?.onPick}
        label="Search screens and states"
        placeholder="Screen or state"
      />
      <List
        screens={found}
        parts={foundParts}
        folds={folds}
        empty={emptySaid(query, choice, since)}
        of={of}
        cut={`${choice} ${query}`}
      />
      {foot}
    </>
  );
  const own: RailSection = {
    id: 'screens',
    name: <ScreensName choice={choice} />,
    count: listed.length,
    action: <FilterButton {...line} />,
    children: list,
  };
  return (
    <aside className="dz-rail st-tree" aria-label={sections ? 'Screens and components' : 'Screens'}>
      <div className="st-selects">{selects}</div>
      {sections ? (
        <RailSections sections={[own, ...sections.others]} open={sections.open} onOpen={sections.onOpen} />
      ) : (
        <>
          <ScreensLine {...line} />
          {list}
        </>
      )}
      {steps && <StateSteps {...steps} />}
    </aside>
  );
}
