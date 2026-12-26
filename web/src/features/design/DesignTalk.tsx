/* A design's comments and findings at the top right. */
import { TalkButtons } from '../sides/TalkButtons.js';
import type { CheckedHere } from './useChecks.js';
import { isUnfixed } from './places.js';
import type { Reviewing } from './useReviewing.js';

export function DesignTalk(props: {
  reviewing: Reviewing;
  checked: CheckedHere;
  /** Break UI's findings on the screen. */
  broke: number;
}) {
  const { reviewing, checked, broke } = props;
  const { panel, toggle, inspecting } = reviewing;
  const shows = inspecting ? undefined : panel;
  const open = [...reviewing.mine, ...reviewing.earlier].filter((p) => isUnfixed(p.comment)).length;
  const { result, findings } = checked;
  const found = findings.length + broke;
  return (
    <TalkButtons
      comments={{
        count: open,
        expanded: shows === 'comments',
        lit: shows === 'gone',
        onToggle: () => toggle('comments'),
      }}
      findings={{
        count: found,
        said: !result ? 'checking' : result.reason === null ? undefined : 'not checked',
        expanded: shows === 'checks',
        onToggle: () => toggle('checks'),
      }}
    />
  );
}
