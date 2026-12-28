/* Screen or State, a small switch at the right end of the first line under the right panel's tabs:
   whether comments, findings and Approve are about the state on view or its whole screen. Both
   sides' Review show it, and put it straight after the tabs. Styles: styles/panel-head.css. */
import { Mark } from './motion.js';

export function ScopeTabs({ onScreen, onPick }: { onScreen: boolean; onPick: (whole: boolean) => void }) {
  return (
    <div className="pt-scoperow">
      <div className="seg tray pt-scope" role="group" aria-label="What the panel is about">
        <button type="button" className="has-mark" aria-pressed={onScreen} onClick={() => !onScreen && onPick(true)}>
          {onScreen && <Mark id="scope-mark" />}
          Screen
        </button>
        <button type="button" className="has-mark" aria-pressed={!onScreen} onClick={() => onScreen && onPick(false)}>
          {!onScreen && <Mark id="scope-mark" />}
          State
        </button>
      </div>
    </div>
  );
}
