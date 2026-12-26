/* The side panel of a review screen: its selects, the Screens line with its filter, and every screen
   with its states. The screen on view is open; a press on an open one folds it, and on any other goes
   to it. Rows carry a status
   mark, why they are listed and the number of open comments. Styles: styles/tree.css. */
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from './Icon.js';
import { Message } from './Message.js';
import {
  filtered,
  MARK_WORDS,
  NOTHING_SAID,
  pickChoice,
  type Choice,
  type TreeMark,
  type TreeScreen,
  type TreeState,
} from './screenRows.js';
import { ScreensLine, type LineProps } from './ScreensLine.js';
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

function State({ state }: { state: TreeState }) {
  return (
    <li>
      <button type="button" className="dz-st st-row" aria-current={state.current} onClick={state.onPick}>
        <Mark mark={state.mark ?? 'none'} said={state.note?.startsWith(state.mark ?? 'none')} />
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
            <State key={s.key} state={s} />
          ))}
        </ul>
      )}
    </li>
  );
}

type Row = TreeScreen & { folded?: boolean };

/** The screens the reader folded. Another place on view, or another choice, opens them again. */
function useFolds(all: TreeScreen[], choice: Choice) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const states = all.flatMap((s) => s.states.map((x) => ({ id: `${s.id}/${x.key}`, current: x.current })));
  const here = states.find((s) => s.current)?.id;
  useEffect(() => setFolded(new Set()), [here, choice]);
  const toggle = (id: string) =>
    setFolded((was) => new Set(was.has(id) ? [...was].filter((x) => x !== id) : [...was, id]));
  const rowOf = (screen: TreeScreen): Row =>
    screen.open && folded.has(screen.id) ? { ...screen, open: false, folded: true } : screen;
  /** A press folds or opens a screen that shows its states; any other is gone to. */
  const press = (screen: TreeScreen) => (screen.open && screen.states.length > 0 ? toggle(screen.id) : screen.onPick());
  return { rowOf, press };
}

type Folds = ReturnType<typeof useFolds>;

function List(props: { screens: TreeScreen[]; folds: Folds; empty: string | undefined }) {
  const { screens, folds, empty } = props;
  return (
    <>
      <ul className="st-list">
        {screens.map((s) => (
          <Screen key={s.id} screen={folds.rowOf(s)} onPress={() => folds.press(s)} />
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

export function ScreenTree(
  props: LineProps & {
    /** Above the Screens line. */
    selects: ReactNode;
    /** Under the list. */
    foot?: ReactNode;
    /** At the very foot: previous and next. */
    steps?: Steps | undefined;
  },
) {
  const { screens, choice, since, selects, foot, steps, onChoice } = props;
  const folds = useFolds(screens, choice);
  // Nothing is said while the comparison may still find something.
  const empty = choice === 'all' || (choice === 'changed' && since?.settling) ? undefined : NOTHING_SAID[choice];
  return (
    <aside className="dz-rail st-tree" aria-label="Screens">
      <div className="st-selects">{selects}</div>
      <ScreensLine {...props} onChoice={(to) => pickChoice(screens, to, onChoice)} />
      <List screens={filtered(screens, choice)} folds={folds} empty={empty} />
      {foot}
      {steps && <StateSteps {...steps} />}
    </aside>
  );
}
