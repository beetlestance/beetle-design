/* The named groups of the panel's screen list, one level deep: a heading that folds over the screens
   of one group, which stand together. A folded heading says what waits inside it. A list without
   groups is its rows and nothing more. Styles: styles/tree.css. */
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from './Icon.js';
import { MARK_WORDS, type TreeScreen } from './screenRows.js';

interface Kept {
  folded: ReadonlySet<string>;
  /** Where the reader was, and what the list was cut to, when last seen. */
  here: string | undefined;
  cut: string;
}

/** Folded groups stay folded as the panel is made anew from page to page. */
const kept = new Map<string, Kept>();

const holdsPlace = (screen: TreeScreen) => screen.open || screen.states.some((s) => s.current);

/** The groups the reader folded. The one gone to opens, and another filter or search opens all. */
function useGroupFolds(of: string, screens: TreeScreen[], cut: string) {
  const current = screens.find((s) => s.states.some((x) => x.current));
  const here = current && `${current.id}/${current.states.find((x) => x.current)?.key}`;
  const group = current?.group;
  const [held, setHeld] = useState<Kept>(() => kept.get(of) ?? { folded: new Set(), here, cut });
  const set = (next: Kept) => {
    kept.set(of, next);
    setHeld(next);
  };
  useEffect(() => {
    if (held.here === here && held.cut === cut) return;
    const folded = new Set(held.cut === cut ? held.folded : []);
    if (held.here !== here && group !== undefined) folded.delete(group);
    set({ folded, here, cut });
  });
  const toggle = (name: string) => {
    const was = held.folded;
    set({ ...held, folded: new Set(was.has(name) ? [...was].filter((x) => x !== name) : [...was, name]) });
  };
  return { folded: held.folded, toggle };
}

/** Neighbours of one group together; a screen with none stands alone. */
function partsOf(screens: TreeScreen[]) {
  const parts: { group: string | undefined; screens: TreeScreen[] }[] = [];
  for (const screen of screens) {
    const last = parts.at(-1);
    if (screen.group !== undefined && last?.group === screen.group) last.screens.push(screen);
    else parts.push({ group: screen.group, screens: [screen] });
  }
  return parts;
}

/** A screen's name under its group's: "Settings appearance" in Settings is "Appearance" there. */
function under(group: string, screen: TreeScreen): TreeScreen {
  const [start, rest] = [screen.title.slice(0, group.length + 1), screen.title.slice(group.length + 1)];
  if (rest === '' || start.toLowerCase() !== `${group.toLowerCase()} `) return screen;
  return { ...screen, title: rest.charAt(0).toUpperCase() + rest.slice(1) };
}

/** A group that is one screen of the same name says nothing more than the screen does. */
const isItself = (group: string, screens: TreeScreen[]) =>
  screens.length === 1 && screens[0]?.title.toLowerCase() === group.toLowerCase();

/** What a folded group says of its screens: the mark that asks for most, and the open comments. */
function Waits({ screens }: { screens: TreeScreen[] }) {
  const mark = (['changes', 'fixed'] as const).find((m) => screens.some((s) => s.mark === m));
  const count = screens.reduce((n, s) => n + (s.count ?? 0), 0);
  return (
    <>
      {mark && (
        <>
          <span className={`crumb-mark is-${mark}`} aria-hidden="true" />
          <span className="sr-only">, {MARK_WORDS[mark]}</span>
        </>
      )}
      {count > 0 && (
        <span className="st-count">
          {count}
          <span className="sr-only"> open</span>
        </span>
      )}
    </>
  );
}

export function ScreenGroups(props: {
  /** Whose folds these are: the project. */
  of: string;
  screens: TreeScreen[];
  /** The filter and search in force. */
  cut: string;
  row: (screen: TreeScreen) => ReactNode;
}) {
  const { of, screens, cut, row } = props;
  const { folded, toggle } = useGroupFolds(of, screens, cut);
  return (
    <ul className="st-list">
      {partsOf(screens).map(({ group, screens: inside }) => {
        if (group === undefined || isItself(group, inside)) return inside.map(row);
        const open = !folded.has(group);
        return (
          <li key={`group ${group}`} className="st-group">
            <button
              type="button"
              className="st-row st-grouphead"
              aria-expanded={open}
              aria-current={!open && inside.some(holdsPlace)}
              onClick={() => toggle(group)}
            >
              <span className="st-chev">
                <Icon name="next" />
              </span>
              <span className="dz-stname">{group}</span>
              {!open && <Waits screens={inside} />}
            </button>
            {open && <ul>{inside.map((screen) => row(under(group, screen)))}</ul>}
          </li>
        );
      })}
    </ul>
  );
}
