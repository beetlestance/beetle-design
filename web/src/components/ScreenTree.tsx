/* The side panel of a review screen: its selects, the chips All and Needs you, and every screen with
   its states. The screen on view is open; each other opens in one click. Rows carry a status mark
   and the number of open comments. Below 761 px it is a sheet. Styles: styles/tree.css. */
import { useState, type ReactNode, type Ref } from 'react';
import { Icon } from './Icon.js';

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
  onPick: () => void;
}

export interface TreeScreen {
  id: string;
  title: string;
  open: boolean;
  mark?: TreeMark | undefined;
  count?: number | undefined;
  note?: string | undefined;
  /** Waits for the reader: shown under Needs you. */
  needs?: boolean | undefined;
  onPick: () => void;
  states: TreeState[];
}

const waits = ({ mark }: TreeState) => mark === 'changes' || mark === 'fixed';

/** The screens that wait for the reader, each open and with only its waiting states. */
const waitingOnly = (screens: TreeScreen[]): TreeScreen[] =>
  screens.filter((s) => s.needs).map((s) => ({ ...s, open: true, states: s.states.filter(waits) }));

/** How many rows wait: states, or the screen itself where none of its states does. */
export const countWaiting = (screens: TreeScreen[]) =>
  waitingOnly(screens).reduce((n, s) => n + Math.max(1, s.states.length), 0);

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
      <button type="button" className="dz-st" aria-current={state.current} onClick={state.onPick}>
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
      <button type="button" className="st-screen" aria-expanded={screen.open} onClick={screen.onPick}>
        <span className="st-chev">
          <Icon name="next" />
        </span>
        <span className="dz-stname">{screen.title}</span>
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

/** A choice at the top of the panel, its name before the value. */
export function TreeSelect(props: {
  label: string;
  value: string;
  choices: readonly { id: string; label: string }[];
  onPick: (id: string) => void;
}) {
  const { label, value, choices, onPick } = props;
  return (
    <label className="st-select">
      <span>{label}</span>
      <select value={value} onChange={(event) => onPick(event.target.value)}>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <Icon name="down" />
    </label>
  );
}

function Chips(props: { needs: number; only: boolean; onOnly: (only: boolean) => void }) {
  const { needs, only, onOnly } = props;
  return (
    <div className="dz-chips" role="group" aria-label="Screens shown">
      <button type="button" className="dz-chip" aria-pressed={!only} onClick={() => onOnly(false)}>
        All
      </button>
      <button type="button" className="dz-chip" aria-pressed={only} onClick={() => onOnly(true)}>
        {needs > 0 ? `Needs you ${needs}` : 'Needs you'}
      </button>
    </div>
  );
}

export function ScreenTree(props: {
  screens: TreeScreen[];
  /** Above the chips. */
  selects: ReactNode;
  /** What waits for the reader; without it there are no chips. */
  needs?: number | undefined;
  /** Needs you, kept by the view where a key changes it too. */
  only?: boolean;
  onOnly?: (only: boolean) => void;
  /** In place of the list under Needs you: what waits, one row each with why. */
  queue?: ReactNode;
  /** Under the list. */
  foot?: ReactNode;
  /** The sheet of a narrow window is open. */
  open: boolean;
  onClose: () => void;
  sheetRef?: Ref<HTMLElement>;
}) {
  const { screens, selects, needs, foot, open, onClose, sheetRef } = props;
  const [own, setOwn] = useState(false);
  const only = props.only ?? own;
  const setOnly = props.onOnly ?? setOwn;
  const queue = only ? props.queue : undefined;
  const shown = only ? waitingOnly(screens) : screens;
  return (
    <aside ref={sheetRef} className={open ? 'dz-rail st-tree is-open' : 'dz-rail st-tree'} aria-label="Screens">
      <div className="st-selects">
        {selects}
        <button type="button" className="btn ghost st-close" onClick={onClose}>
          Close
        </button>
      </div>
      {needs !== undefined && <Chips needs={needs} only={only} onOnly={setOnly} />}
      {queue ?? (
        <>
          <ul className="st-list">
            {shown.map((s) => (
              <Screen key={s.id} screen={s} />
            ))}
          </ul>
          {only && shown.length === 0 && <p className="st-none">Nothing needs you.</p>}
        </>
      )}
      {foot}
    </aside>
  );
}
