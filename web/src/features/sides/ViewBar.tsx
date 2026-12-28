/* The top bar's second pill, the same on both sides: the side, the views, comments and findings,
   then the theme and Help. */
import { useContext, type ReactNode } from 'react';
import { useReadOnly } from '../../app/account.js';
import { tip } from '../../components/HoverLabel.js';
import { Mark } from '../../components/motion.js';
import { ThemeButton } from '../../components/Theme.js';
import { HelpMenu } from '../review/help/HelpMenu.js';
import { ViewPressed } from './pressed.js';
import { SideToggle, type Place } from './SideToggle.js';
import { TalkButtons } from './TalkButtons.js';

export function ViewBar<V extends string>(props: {
  place: Place;
  views: readonly (readonly [V, string, string])[];
  view: V;
  onView: (view: V) => void;
  /** The id of what the views show. */
  main: string;
  /** Without it (while a view loads) Help is there but disabled. */
  onGuide?: (() => void) | undefined;
  /** Comments and findings with what they open; without it both are off. */
  talk?: ReactNode;
}) {
  const { place, views, view, onView, main, onGuide, talk } = props;
  const pressed = useContext(ViewPressed);
  const chosen = views.find(([id]) => id === pressed)?.[0] ?? view;
  const readOnly = useReadOnly();
  return (
    <div className="rv-bar">
      <div className="rv-tabs" data-part="tabs">
        <SideToggle place={place} />
        <div className="tab-list" role="tablist" aria-label="Views">
          {views.map(([id, name, title]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={chosen === id}
              aria-controls={main}
              className="tab has-mark"
              {...tip(title)}
              onClick={() => chosen !== id && onView(id)}
            >
              {chosen === id && <Mark id="view-mark" />}
              {name}
            </button>
          ))}
        </div>
      </div>
      {talk ?? <TalkButtons />}
      <div className="rv-end" data-part="tabs">
        <ThemeButton />
        <HelpMenu onGuide={onGuide} />
        {readOnly && view === 'matrix' && <span className="rv-viewer">Viewer · read only</span>}
      </div>
    </div>
  );
}
