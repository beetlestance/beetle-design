import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';

/** What a Viewer is told when they try to comment or decide (`c`, `a`, `r`). */
export const READ_ONLY_SAID = 'Read only: the owner comments and decides. You can open every case and export comments.';

const HINT =
  'You are a Viewer: you can open every project and shared link, and export comments. The owner comments and decides.';

/** The quiet note that a Viewer's session is read only (decision 022, option A): what a Viewer cannot
    do is not drawn, and this says why. It takes focus so its hover label reaches the keyboard. */
export function ReadOnly() {
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- focusable so keyboard users get its hover label
    <span className="read-only" tabIndex={0} {...tip(`Read only: ${HINT}`)}>
      <Icon name="eye" />
      Read only
    </span>
  );
}

/** The note in its own small pill, at the top right of Matrix, Coverage and Findings. */
export function ReadOnlyPill() {
  return (
    <div className="read-only-pill">
      <ReadOnly />
    </div>
  );
}
