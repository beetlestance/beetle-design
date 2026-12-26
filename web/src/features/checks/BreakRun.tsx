/* Break UI at the top of Checks' list: what it does or did, its button and its progress. */
import type { ReactNode } from 'react';

export function BreakRun(props: {
  /** What it does, is doing or did. */
  line: string;
  button: string;
  /** Without it the button is off: the implementation has no live page to break. */
  onPress?: (() => void) | undefined;
  /** While it runs: screens done of those asked for. */
  progress?: { done: number; of: number } | undefined;
  /** For a screen reader: the start and the end. */
  said?: string | undefined;
  children?: ReactNode;
}) {
  const { line, button, onPress, progress, said, children } = props;
  return (
    <div className="ck-run">
      <h3>Break UI</h3>
      <span className="ck-runline">{line}</span>
      <button type="button" className="btn ghost" disabled={!onPress} onClick={onPress}>
        {button}
      </button>
      {progress && (
        <progress
          className="bk-bar"
          aria-label="Break UI: screens done"
          max={Math.max(1, progress.of)}
          value={progress.done}
        />
      )}
      {children}
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}
