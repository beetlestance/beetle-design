/* Screen or State, over the right panel's own tabs: whether comments, findings and Approve are about
   the state on view or its whole screen. Both sides' Review show it. Styles: styles/design.css. */
export function ScopeTabs({ onScreen, onPick }: { onScreen: boolean; onPick: (whole: boolean) => void }) {
  return (
    <div className="seg tray pt-scope" role="group" aria-label="What the panel is about">
      <button type="button" aria-pressed={onScreen} onClick={() => !onScreen && onPick(true)}>
        Screen
      </button>
      <button type="button" aria-pressed={!onScreen} onClick={() => onScreen && onPick(false)}>
        State
      </button>
    </div>
  );
}
