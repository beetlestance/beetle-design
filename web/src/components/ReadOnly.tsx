import { useAccount, useProjectRole } from '../app/account.js';
import { Avatar } from './Avatar.js';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';

/** What a Viewer is told when they try to comment or decide (`c`, `a`, `r`). */
export const READ_ONLY_SAID = 'Read only: you are a Viewer on this project.';

const HINT = 'You are a Viewer: you can open what you can see and export comments. Reviewers comment and decide.';

/** The quiet note that a Viewer's session is read only (decision 022, option A): what a Viewer cannot
    do is not drawn, and this says why. It takes focus so its hover label reaches the keyboard. */
export function ReadOnly() {
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- focusable so keyboard users get its hover label
    <span className="read-only" tabIndex={0} {...tip(HINT)}>
      <Icon name="eye" />
      Viewer · read only
    </span>
  );
}

/** The same note for a Reviewer, beside the decisions: they judge, and do not upload or edit. */
export function ReviewerChip() {
  const name = useAccount().data?.account.name ?? '';
  const reviewer = useProjectRole() === 'reviewer';
  if (!reviewer) return null;
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- focusable so keyboard users get its hover label
    <span className="read-only" tabIndex={0} {...tip(`${name}, Reviewer on this project`)}>
      <Avatar person={{ name, kind: 'member' }} size="xs" />
      Reviewer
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
