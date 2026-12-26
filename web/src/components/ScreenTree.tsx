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
  CHOICE_NAMES,
  filtered,
  MARK_WORDS,
  NOTHING_SAID,
  countOf,
  pickChoice,
  searched,
  type Choice,
  type Since,
  type TreeMark,
  type TreeScreen,
  type TreeState,
} from './screenRows.js';
import { RailSections, type RailSection } from './RailSections.js';
import { ScreenGroups } from './ScreenGroups.js';
import { FilterButton, ScreensHead, ScreensLine, ScreensName, type LineProps } from './ScreensLine.js';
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

/** A quiet way from the end of the list to what is looked at elsewhere. */
export interface More {
  key: string;
  said: string;
  onPick: () => void;
}

function List(props: {
  screens: TreeScreen[];
  more: More[];
  folds: Folds;
  empty: string | undefined;
  /** Said under what is listed, while there may be more of it. */
  waiting: string | undefined;
  of: string;
  cut: string;
}) {
  const { screens, more, folds, empty, waiting, of, cut } = props;
  const none = screens.length === 0 && more.length === 0;
  const row = (s: TreeScreen) => <Screen key={s.id} screen={folds.rowOf(s)} onPress={() => folds.press(s)} />;
  return (
    <>
      <ScreenGroups {...{ of, screens, cut, row }} />
      {more.map(({ key, said, onPick }) => (
        <button key={key} type="button" className="st-row st-more" onClick={onPick}>
          {said}
          <Icon name="next" />
        </button>
      ))}
      {!none && waiting && <p className="st-waiting">{waiting}</p>}
      {none && empty && (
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

/** "Still comparing 12 states": a list of what changed is not all there until each was compared. */
function waitingSaid(choice: Choice, since: Since | undefined) {
  if (choice !== 'changed' || !since?.settling) return undefined;
  const n = since.waiting ?? 0;
  return n > 0 ? `Still comparing ${n} ${n === 1 ? 'state' : 'states'}` : 'Still comparing…';
}

/** What an empty list says; nothing while All has nothing to list. */
export function emptySaid(query: string, choice: Choice, since: Since | undefined, what = 'screen or state') {
  if (query.trim()) return `No ${what} is named “${query.trim()}”${choice === 'all' ? '' : ' here'}.`;
  if (choice === 'all') return undefined;
  return waitingSaid(choice, since) ?? NOTHING_SAID[choice];
}

/** Sections that fold the screens' list, where there is more than it to list. */
export interface Folding {
  open: string;
  onOpen: (id: string) => void;
  /** Those after Screens. */
  others: RailSection[];
}

/** One search field and filter for every section of the panel, held by the view. */
export interface OneFind {
  query: string;
  onQuery: (query: string) => void;
  /** The rows of the other sections, which the menu's numbers count too. */
  rows: TreeScreen[];
  /** Where Enter goes when no screen is found. */
  first: (() => void) | undefined;
}

/** The field over every section, the filter at its right end. */
function Find({ line, find, first }: { line: LineProps; find: OneFind; first: (() => void) | undefined }) {
  const said = line.choice === 'all' ? 'Search' : `Search in ${CHOICE_NAMES[line.choice]}`;
  return (
    <div className="st-find">
      <Search query={find.query} onQuery={find.onQuery} first={first ?? find.first} label={said} placeholder={said} />
      <FilterButton {...line} screens={[...line.screens, ...find.rows]} of="the panel" />
    </div>
  );
}

type TreeProps = LineProps & {
  sections?: Folding | undefined;
  /** At the end of the screens. */
  more?: More[] | undefined;
  /** Whose folded groups are kept: the project. */
  of?: string | undefined;
  /** Given, search and filter are one, above the sections; else they belong to the screens. */
  find?: OneFind | undefined;
  /** Above the Screens line. */
  selects: ReactNode;
  /** Under the list. */
  foot?: ReactNode;
  /** At the very foot: previous and next. */
  steps?: Steps | undefined;
};

/** The screens' search, and what it leaves of them. */
function useFound({ screens, choice, find }: TreeProps) {
  const [own, setOwn] = useState('');
  const [query, setQuery] = find ? [find.query, find.onQuery] : [own, setOwn];
  const listed = filtered(screens, choice);
  const found = searched(listed, query);
  const first = (found[0]?.states[0] ?? found[0])?.onPick;
  // One field over every section counts the rows it lists; the screens' own counts screens.
  return { query, setQuery, found, first, count: find ? countOf(found, 'all') : listed.length };
}

/** The screens' own section: their list, with its search and filter where the view has no one. */
function useOwn(props: TreeProps) {
  const { choice, since, foot, find, of = '' } = props;
  const { query, setQuery, found, first, count } = useFound(props);
  const folds = useFolds(props.screens, choice, query);
  const list = (
    <>
      {!find && (
        <Search
          query={query}
          onQuery={setQuery}
          first={first}
          label="Search screens and states"
          placeholder="Screen or state"
        />
      )}
      <List
        screens={found}
        more={query.trim() ? [] : (props.more ?? [])}
        folds={folds}
        empty={emptySaid(query, choice, since)}
        waiting={waitingSaid(choice, since)}
        of={of}
        cut={`${choice} ${query}`}
      />
      {foot}
    </>
  );
  return { list, first, count };
}

export function ScreenTree(props: TreeProps) {
  const { screens, selects, steps, onChoice, sections, find } = props;
  // One filter's choice is the view's to act on; the screens' own opens its first match.
  const line = { ...props, onChoice: find ? onChoice : (to: Choice) => pickChoice(screens, to, onChoice) };
  const { list, first, count } = useOwn(props);
  const own: RailSection = {
    id: 'screens',
    name: find ? 'Screens' : <ScreensName choice={props.choice} />,
    count,
    children: list,
  };
  return (
    <aside className="dz-rail st-tree" aria-label={sections ? 'Screens and components' : 'Screens'}>
      <div className="st-selects">{selects}</div>
      {find && <Find line={line} find={find} first={first} />}
      {sections ? (
        <RailSections sections={[own, ...sections.others]} open={sections.open} onOpen={sections.onOpen} />
      ) : (
        <>
          {find ? <ScreensHead count={count} /> : <ScreensLine {...line} />}
          {list}
        </>
      )}
      {steps && <StateSteps {...steps} />}
    </aside>
  );
}
