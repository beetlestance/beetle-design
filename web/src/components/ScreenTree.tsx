/* The side panel of a review screen: its selects, the chips All, Changed and Needs you, and every screen with
   its states. The screen on view is open; each other opens in one click. Rows carry a status mark
   and the number of open comments. Styles: styles/tree.css. */
import { useState, type ComponentProps, type ReactNode } from 'react';
import { plainTip } from './HoverLabel.js';
import { Icon } from './Icon.js';
import { Message } from './Message.js';
import { StateSteps, type Steps } from './StateSteps.js';

export type TreeMark = 'approved' | 'changes' | 'fixed' | 'undecided' | 'fail' | 'none';

export const MARK_WORDS: Record<TreeMark, string> = {
  approved: 'Approved',
  changes: 'Changes requested',
  fixed: 'Fixed, check it',
  undecided: 'Not decided',
  fail: 'Does not load',
  none: '',
};

export interface TreeState {
  key: string;
  title: string;
  current: boolean;
  mark?: TreeMark | undefined;
  /** Open comments. */
  count?: number | undefined;
  /** Said at the right: "fails", "changed", "not in the design". */
  note?: string | undefined;
  /** Looks different than in the version before: shown under Changed. */
  changed?: boolean | undefined;
  /** Could not be compared with the version before: listed under Changed, not counted. */
  unread?: boolean | undefined;
  /** Its approval did not carry to this version: shown under Needs you. */
  again?: boolean | undefined;
  onPick: () => void;
}

export interface TreeScreen {
  id: string;
  title: string;
  open: boolean;
  mark?: TreeMark | undefined;
  count?: number | undefined;
  note?: string | undefined;
  /** Said after the name, open or not: "3 variants". */
  tag?: string | undefined;
  /** A variant of it is picked: a tick after the tag. */
  picked?: boolean | undefined;
  /** Waits for the reader: shown under Needs you. */
  needs?: boolean | undefined;
  /** Looks different than in the version before: shown under Changed. */
  changed?: boolean | undefined;
  onPick: () => void;
  states: TreeState[];
}

/** What screens are held against for Changed; without it there is no such chip. */
export interface Since {
  /** "v10". */
  label: string;
  /** Some screen is still being compared, so the count is not settled. */
  settling: boolean;
  /** Some state could not be compared. */
  unread?: boolean;
}

const waits = ({ mark, again }: TreeState) => mark === 'changes' || mark === 'fixed' || again === true;

/** Some screens, each with only the states that belong, open where it has any. */
const only = (screens: TreeScreen[], belongs: (state: TreeState) => boolean | undefined): TreeScreen[] =>
  screens.map((s) => {
    const states = s.states.filter(belongs);
    return { ...s, open: states.length > 0 || s.open, states };
  });

const waitingOnly = (screens: TreeScreen[]) =>
  only(
    screens.filter((s) => s.needs),
    waits,
  );

const changedOnly = (screens: TreeScreen[]) =>
  only(
    screens.filter((s) => s.changed || s.states.some((state) => state.unread)),
    (state) => state.changed || state.unread,
  );

/** Those found changed: states, or a screen where none of its states is. */
const countChanged = (screens: TreeScreen[]) =>
  rowsIn(
    only(
      screens.filter((s) => s.changed),
      (state) => state.changed,
    ),
  );

/** How many rows there are: states, or the screen itself where none of its states is one. */
const rowsIn = (screens: TreeScreen[]) => screens.reduce((n, s) => n + Math.max(1, s.states.length), 0);

export const countWaiting = (screens: TreeScreen[]) => rowsIn(waitingOnly(screens));

type Filter = 'all' | 'changed' | 'needs';

function Mark({ mark }: { mark: TreeMark | undefined }) {
  if (!mark || mark === 'none') return null;
  return (
    <>
      <span className={`crumb-mark is-${mark === 'fail' ? 'changes' : mark}`} aria-hidden="true" />
      <span className="sr-only">, {MARK_WORDS[mark]}</span>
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

function State({ state }: { state: TreeState }) {
  return (
    <li>
      <button type="button" className="dz-st st-row" aria-current={state.current} onClick={state.onPick}>
        <Mark mark={state.mark ?? 'none'} />
        <span className="dz-stname">{state.title}</span>
        {state.note && <span className="dz-fails">{state.note}</span>}
        <Count n={state.count} />
      </button>
    </li>
  );
}

function Screen({ screen }: { screen: TreeScreen }) {
  return (
    <li>
      <button
        type="button"
        className="st-screen st-row"
        aria-expanded={screen.open}
        aria-current={screen.open && screen.states.length === 0}
        onClick={screen.onPick}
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
        {!screen.open && (
          <>
            {screen.note && <span className="dz-fails">{screen.note}</span>}
            <Mark mark={screen.mark} />
            <Count n={screen.count} />
          </>
        )}
      </button>
      {screen.open && screen.states.length > 0 && (
        <ul>
          {screen.states.map((s) => (
            <State key={s.key} state={s} />
          ))}
        </ul>
      )}
    </li>
  );
}

interface ChipsProps {
  filter: Filter;
  onFilter: (filter: Filter) => void;
  needs: number;
  /** What waits may still grow. */
  comparing: boolean;
  since: (Since & { count: number }) | undefined;
}

/** What the count reads and what is said of it. No number is shown before it is final, and none
    that says nothing differs where not all could be compared. */
function countSaid({ settling, unread, count }: Since & { count: number }) {
  if (settling) return { shown: '…', note: 'still comparing' };
  if (!unread) return { shown: String(count), note: undefined };
  return { shown: count > 0 ? String(count) : '?', note: 'some could not be compared' };
}

function ChangedChip({ since, chip }: { since: Since & { count: number }; chip: ComponentProps<'button'> }) {
  const { shown, note } = countSaid(since);
  return (
    <button
      {...chip}
      {...plainTip(`Changed since ${since.label}${note ? `: ${note}` : ''}`)}
      aria-busy={since.settling}
    >
      Changed {/* Its room is kept, so the other chips stay where they are. */}
      <span className="dz-chip-count">
        <span aria-hidden={since.settling}>{shown}</span>
        {note && <span className="sr-only">, {note}</span>}
      </span>
    </button>
  );
}

/** As Changed does: no number is shown while it may still grow. */
function NeedsChip({
  needs,
  comparing,
  chip,
}: Pick<ChipsProps, 'needs' | 'comparing'> & { chip: ComponentProps<'button'> }) {
  if (!comparing) return <button {...chip}>{needs > 0 ? `Needs you ${needs}` : 'Needs you'}</button>;
  return (
    <button {...chip} {...plainTip('Needs you: still comparing')} aria-busy>
      Needs you{' '}
      <span className="dz-chip-count">
        <span aria-hidden>…</span>
        <span className="sr-only">, still comparing</span>
      </span>
    </button>
  );
}

function Chips({ filter, onFilter, needs, comparing, since }: ChipsProps) {
  const chip = (to: Filter) => ({
    type: 'button' as const,
    className: 'dz-chip',
    'aria-pressed': filter === to,
    onClick: () => onFilter(to),
  });
  return (
    <div className="dz-chips" role="group" aria-label="Screens shown">
      <button {...chip('all')}>All</button>
      {since && <ChangedChip since={since} chip={chip('changed')} />}
      <NeedsChip needs={needs} comparing={comparing} chip={chip('needs')} />
    </div>
  );
}

/** The chip picked. Needs you may be kept by the view, where a key changes it too. */
function useFilter(props: { only?: boolean; onOnly?: (only: boolean) => void; since?: Since | undefined }) {
  const [own, setOwn] = useState(false);
  const [changed, setChanged] = useState(false);
  const needs = props.only ?? own;
  const setNeeds = props.onOnly ?? setOwn;
  const filter: Filter = needs ? 'needs' : changed && props.since ? 'changed' : 'all';
  const pick = (to: Filter) => {
    setNeeds(to === 'needs');
    setChanged(to === 'changed');
  };
  return [filter, pick] as const;
}

/** What is said where a filter leaves nothing; nothing while it may still find something. */
function nothing(filter: Filter, since: Since | undefined, comparing: boolean) {
  if (filter === 'needs') return comparing ? undefined : 'Nothing needs you.';
  return filter === 'changed' && !since?.settling ? 'Nothing changed.' : undefined;
}

function List({ screens, empty }: { screens: TreeScreen[]; empty: string | undefined }) {
  return (
    <>
      <ul className="st-list">
        {screens.map((s) => (
          <Screen key={s.id} screen={s} />
        ))}
      </ul>
      {screens.length === 0 && empty && (
        <Message small>
          <p>{empty}</p>
        </Message>
      )}
    </>
  );
}

export function ScreenTree(props: {
  screens: TreeScreen[];
  /** Above the chips. */
  selects: ReactNode;
  /** What waits for the reader; without it there are no chips. */
  needs?: number | undefined;
  /** An approval is still being compared, so more may yet need the reader. */
  comparing?: boolean;
  since?: Since | undefined;
  /** Needs you, kept by the view where a key changes it too. */
  only?: boolean;
  onOnly?: (only: boolean) => void;
  /** In place of the list under Needs you: what waits, one row each with why. */
  queue?: ReactNode;
  /** Under the list. */
  foot?: ReactNode;
  /** At the very foot: previous and next. */
  steps?: Steps | undefined;
}) {
  const { screens, selects, needs, comparing = false, since, foot, steps } = props;
  const [filter, setFilter] = useFilter(props);
  const changed = changedOnly(screens);
  const shown = { all: screens, changed, needs: waitingOnly(screens) }[filter];
  const queue = filter === 'needs' ? props.queue : undefined;
  return (
    <aside className="dz-rail st-tree" aria-label="Screens">
      <div className="st-selects">{selects}</div>
      {needs !== undefined && (
        <Chips
          filter={filter}
          onFilter={setFilter}
          needs={needs}
          comparing={comparing}
          since={since && { ...since, count: countChanged(screens) }}
        />
      )}
      {queue ?? <List screens={shown} empty={nothing(filter, since, comparing)} />}
      {foot}
      {steps && <StateSteps {...steps} />}
    </aside>
  );
}
