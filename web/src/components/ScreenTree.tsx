/* The side panel of a review screen: its selects, the Screens line with its filter, and every screen
   with its states. The screen on view is open; each other opens in one click. Rows carry a status
   mark, why they are listed and the number of open comments. Styles: styles/tree.css. */
import type { ReactNode } from 'react';
import { Icon } from './Icon.js';
import { Message } from './Message.js';
import {
  filtered,
  MARK_WORDS,
  NOTHING_SAID,
  pickChoice,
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
  // Nothing is said while the comparison may still find something.
  const empty = choice === 'all' || (choice === 'changed' && since?.settling) ? undefined : NOTHING_SAID[choice];
  return (
    <aside className="dz-rail st-tree" aria-label="Screens">
      <div className="st-selects">{selects}</div>
      <ScreensLine {...props} onChoice={(to) => pickChoice(screens, to, onChoice)} />
      <List screens={filtered(screens, choice)} empty={empty} />
      {foot}
      {steps && <StateSteps {...steps} />}
    </aside>
  );
}
