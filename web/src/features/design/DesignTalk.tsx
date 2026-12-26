/* A design's comments and findings at the top right, and what a direction may do beside them. */
import type { ReactNode } from 'react';
import { TalkButtons } from '../sides/TalkButtons.js';
import type { CheckedHere } from './useChecks.js';
import { isUnfixed } from './places.js';
import type { Reviewing } from './useReviewing.js';

export function DesignTalk(props: {
  reviewing: Reviewing;
  checked: CheckedHere;
  /** Break UI's findings on the screen. */
  broke: number;
  actions?: ReactNode;
}) {
  const { reviewing, checked, broke, actions } = props;
  const { panel, setPanel } = reviewing;
  const open = [...reviewing.mine, ...reviewing.earlier].filter((p) => isUnfixed(p.comment)).length;
  const { result, findings } = checked;
  const found = findings.length + broke;
  return (
    <TalkButtons
      comments={{
        count: open,
        expanded: panel === 'comments',
        lit: panel === 'gone',
        onToggle: () => setPanel(panel === 'comments' ? 'none' : 'comments'),
      }}
      findings={{
        count: found,
        said: !result ? 'checking' : result.reason === null ? undefined : 'not checked',
        expanded: panel === 'checks',
        onToggle: () => setPanel(panel === 'checks' ? 'none' : 'checks'),
      }}
    >
      {actions}
    </TalkButtons>
  );
}
