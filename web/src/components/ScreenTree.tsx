/* The side panel of a review screen: its selects, one search with the filter inside it, and every
   screen with its states. The screen on view is open; a press on an open one folds it, and on any
   other goes to it. Rows carry a status mark, why they are listed and the number of open comments. Styles: styles/tree.css. */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cutTip, tip } from './HoverLabel.js';
import { useComeAndGo } from './motion.js';
import { Icon } from './Icon.js';
import { Message } from './Message.js';
import {
  byComparing,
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
import { FilterButton, ScreensHead, type LineProps } from './ScreensLine.js';
import { StateSteps, type Steps } from './StateSteps.js';
import { useShowCurrent } from './useShowCurrent.js';

/** `said` when the row's own words already say it. */
export function Mark({ mark, said }: { mark: TreeMark | undefined; said?: boolean | undefined }) {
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

/** Cut where the row has no room for it, and then whole in its label. */
export const Name = ({ children }: { children: string }) => (
  <span className="dz-stname" {...cutTip(children)}>
    {children}
  </span>
);

export function StateRow({ state }: { state: TreeState }) {
  return (
    <li>
      <button
        type="button"
        className="dz-st st-row"
        aria-current={state.current}
        data-row={state.key}
        onClick={state.onPick}
        {...(state.hint && tip(state.hint))}
      >
        <Mark mark={state.mark ?? 'none'} said={state.unsaid || state.note?.startsWith(state.mark ?? 'none')} />
        {/* A row with its own label has the name in it, so the name has none. */}
        {state.hint ? <span className="dz-stname">{state.title}</span> : <Name>{state.title}</Name>}
        {state.note && <span className="dz-fails">{state.note}</span>}
        {state.by && <span className="st-by">{state.by}</span>}
        <Count n={state.count} />
      </button>
    </li>
  );
}

/** Rows of one fold of a screen together, in the order they come. */
function foldsOf(states: TreeState[]) {
  const out: { group: string | undefined; states: TreeState[] }[] = [];
  for (const state of states) {
    const last = out.at(-1);
    if (last && last.group === state.group) last.states.push(state);
    else out.push({ group: state.group, states: [state] });
  }
  return out;
}

/** A screen's rows, and where they are of kinds, each kind as a fold. */
function States({ states }: { states: TreeState[] }) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (group: string) =>
    setFolded((was) => new Set(was.has(group) ? [...was].filter((x) => x !== group) : [...was, group]));
  const rows = (list: TreeState[]) => list.map((s) => <StateRow key={s.key} state={s} />);
  return (
    <ul>
      {foldsOf(states).map(({ group, states: inside }) => {
        if (group === undefined) return rows(inside);
        const open = !folded.has(group);
        return (
          <li key={`kind ${group}`} className="st-kind">
            <button
              type="button"
              className="st-row st-kindhead"
              aria-expanded={open}
              aria-current={!open && inside.some((s) => s.current)}
              onClick={() => toggle(group)}
            >
              <span className="st-chev">
                <Icon name="next" />
              </span>
              <span className="dz-stname">{group}</span>
            </button>
            {open && <ul>{rows(inside)}</ul>}
          </li>
        );
      })}
    </ul>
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
    <li data-screen={screen.id}>
      <button
        type="button"
        className="st-screen st-row"
        aria-expanded={screen.open}
        aria-current={holdsCurrent(screen)}
        // Folded over the state on view, it is not the place itself (useShowCurrent).
        data-row={screen.folded ? undefined : ''}
        onClick={onPress}
      >
        <span className="st-chev">
          <Icon name="next" />
        </span>
        <Name>{screen.title}</Name>
        {screen.tag && <span className="st-tag">{screen.tag}</span>}
        {screen.picked && (
          <span className="st-picked">
            <Icon name="approve" />
            <span className="sr-only">, picked</span>
          </span>
        )}
        <ScreenSaid screen={screen} />
      </button>
      {screen.open && screen.states.length > 0 && <States states={screen.states} />}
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

const statesOf = (n: number) => `${n} ${n === 1 ? 'state' : 'states'}`;

/** "Still comparing 12 states": a list of what changed is not all there until each was compared. Then
    how many of those listed are still being checked. */
function waitingSaid(choice: Choice, since: Since | undefined) {
  if (!byComparing(choice) || !since) return undefined;
  const { settling, waiting = 0, may = 0 } = since;
  if (settling) return waiting > 0 ? `Still comparing ${statesOf(waiting)}` : 'Still comparing…';
  return may > 0 ? `Checking ${statesOf(may)} that may have changed` : undefined;
}

/** What an empty list says; nothing while All has nothing to list. */
export function emptySaid(query: string, choice: Choice, since: Since | undefined, what = 'screen or state') {
  if (query.trim()) return `No ${what} is named “${query.trim()}”${choice === 'all' ? '' : ' here'}.`;
  if (choice === 'all') return undefined;
  return waitingSaid(choice, since) ?? NOTHING_SAID[choice];
}

/** The same of the screens' own list, where what changed is all hidden. */
function noneSaid({ screens, choice, since }: TreeProps, query: string) {
  const said = emptySaid(query, choice, since);
  const hides = choice === 'changed' && said === NOTHING_SAID.changed && countOf(screens, 'hidden') > 0;
  return hides ? 'No visible changes.' : said;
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
function Find(props: { line: LineProps; find: OneFind; first: (() => void) | undefined; of: string }) {
  const { line, find, first, of } = props;
  const said = line.choice === 'all' ? 'Search' : `Search in ${CHOICE_NAMES[line.choice]}`;
  return (
    <div className="st-find">
      <Search query={find.query} onQuery={find.onQuery} first={first ?? find.first} label={said} placeholder={said} />
      <FilterButton {...line} screens={[...line.screens, ...find.rows]} of={of} />
    </div>
  );
}

type TreeProps = LineProps & {
  sections?: Folding | undefined;
  /** At the end of the screens. */
  more?: More[] | undefined;
  /** Said where there is no screen at all. */
  none?: string | undefined;
  /** Whose folded groups are kept: the project. */
  of?: string | undefined;
  /** Given, the view holds what is searched, as for several sections; else the panel does. */
  find?: OneFind | undefined;
  /** Above the search. */
  selects: ReactNode;
  /** Under the list. */
  foot?: ReactNode;
  /** At the very foot: previous and next. */
  steps?: Steps | undefined;
};

/** The view's own field and choice, or the panel's: choosing then opens the first match. */
function useFind(props: TreeProps): { find: OneFind; onChoice: (to: Choice) => void } {
  const { screens, onChoice, find } = props;
  const [query, onQuery] = useState('');
  if (find) return { find, onChoice };
  return {
    find: { query, onQuery, rows: [], first: undefined },
    onChoice: (to) => pickChoice(screens, to, onChoice),
  };
}

/** The screens' own section: what the search and the choice leave of them. */
function useOwn(props: TreeProps, query: string) {
  const { screens, choice, since, foot, of = '' } = props;
  const found = searched(filtered(screens, choice), query);
  const first = (found[0]?.states[0] ?? found[0])?.onPick;
  const folds = useFolds(screens, choice, query);
  const list = (
    <>
      <List
        screens={found}
        more={query.trim() ? [] : (props.more ?? [])}
        folds={folds}
        empty={noneSaid(props, query) ?? (screens.length === 0 ? props.none : undefined)}
        waiting={waitingSaid(choice, since)}
        of={of}
        cut={`${choice} ${query}`}
      />
      {foot}
    </>
  );
  return { list, first, count: countOf(found, 'all') };
}

export function ScreenTree(props: TreeProps) {
  const { selects, steps, sections } = props;
  const rail = useRef<HTMLElement>(null);
  useComeAndGo(rail, 'rail');
  useShowCurrent(rail);
  const { find, onChoice } = useFind(props);
  const { list, first, count } = useOwn(props, find.query);
  const own: RailSection = { id: 'screens', name: 'Screens', count, children: list };
  return (
    <aside
      ref={rail}
      className="dz-rail st-tree"
      aria-label={sections ? 'Screens, flows, components and stylesheet' : 'Screens'}
    >
      <div className="st-selects">{selects}</div>
      <Find line={{ ...props, onChoice }} find={find} first={first} of={sections ? 'the panel' : 'screens'} />
      {sections ? (
        <RailSections sections={[own, ...sections.others]} open={sections.open} onOpen={sections.onOpen} />
      ) : (
        <>
          <ScreensHead count={count} />
          {list}
        </>
      )}
      {steps && <StateSteps {...steps} />}
    </aside>
  );
}
