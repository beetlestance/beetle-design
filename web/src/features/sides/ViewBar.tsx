/* The top bar's second pill, the same on both sides: the side, the views, comments and findings,
   then the theme and Help. */
import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { ThemeButton } from '../../components/Theme.js';
import { HelpMenu } from '../review/help/HelpMenu.js';
import { SideToggle, type Place } from './SideToggle.js';
import { TalkButtons } from './TalkButtons.js';

export function ViewBar<V extends string>(props: {
  place: Place;
  /** Why the side cannot be switched on this view, when it cannot. */
  stays?: string | undefined;
  views: readonly (readonly [V, string, string])[];
  view: V;
  /** The views this one cannot open, each with why: it keeps its place. */
  off?: Partial<Record<V, string>> | undefined;
  onView: (view: V) => void;
  /** The id of what the views show. */
  main: string;
  /** Without it (while a view loads) Help is there but disabled. */
  onGuide?: (() => void) | undefined;
  /** Comments and findings with what they open; without it both are off. */
  talk?: ReactNode;
}) {
  const { place, stays, views, view, off = {} as Partial<Record<V, string>>, onView, main, onGuide, talk } = props;
  return (
    <div className="rv-bar">
      <div className="rv-tabs" data-part="tabs">
        <SideToggle place={place} stays={stays} />
        <div className="tab-list" role="tablist" aria-label="Views">
          {views.map(([id, name, title]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              aria-controls={main}
              className="tab"
              aria-disabled={off[id] === undefined ? undefined : true}
              {...tip(off[id] === undefined ? title : `${name}: ${off[id]}`)}
              onClick={() => view !== id && off[id] === undefined && onView(id)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {talk ?? <TalkButtons />}
      <div className="rv-end" data-part="tabs">
        <ThemeButton />
        <HelpMenu onGuide={onGuide} />
      </div>
    </div>
  );
}
