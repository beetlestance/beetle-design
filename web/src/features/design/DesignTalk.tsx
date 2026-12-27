/* A design's comments and findings at the top right. */
import { TalkButtons } from '../sides/TalkButtons.js';
import type { CheckedHere } from './useChecks.js';
import type { Reviewing } from './useReviewing.js';

export function DesignTalk(props: {
  reviewing: Reviewing;
  checked: CheckedHere;
  /** Open comments and findings, on what the panel is about. */
  counts: { open: number; findings: number | undefined };
}) {
  const { reviewing, checked, counts } = props;
  const { panel, toggle, inspecting } = reviewing;
  const shows = inspecting ? undefined : panel;
  const { result } = checked;
  return (
    <TalkButtons
      comments={{
        count: counts.open,
        expanded: shows === 'comments',
        lit: shows === 'gone',
        onToggle: () => toggle('comments'),
      }}
      findings={{
        count: counts.findings ?? 0,
        said: !result ? 'checking' : result.reason === null ? undefined : 'not checked',
        expanded: shows === 'checks',
        onToggle: () => toggle('checks'),
      }}
    />
  );
}
