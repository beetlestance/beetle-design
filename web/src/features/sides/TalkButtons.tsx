/* At the top right on both sides and on every view: comments (`t`) and findings (`h`), each with its
   count. A view that shows neither keeps both in their places, off, and says where they are. */
import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { moved } from '../../components/motion.js';
import { ShortLabel } from '../../components/ShortLabel.js';

export interface TalkState {
  /** Open comments, or findings. */
  count?: number;
  /** Said of the count in place of it: "checking", "not checked". */
  said?: string | undefined;
  expanded: boolean;
  /** Lit for what is on view besides: the comments on screens that are gone. */
  lit?: boolean;
  /** Why it is off here, when it is. */
  why?: string | undefined;
  onToggle: () => void;
}

const ON_A_SCREEN = 'open a screen in Review';

const KINDS = {
  comments: {
    name: 'Comments',
    key: 't',
    icon: 'comment',
    said: (n: number) => (n > 0 ? `${n} open` : 'none open'),
  },
  findings: {
    name: 'Findings',
    key: 'h',
    icon: 'checks',
    said: (n: number) => (n > 0 ? `${n} found` : 'nothing found'),
  },
} as const;

/** What a button says and whether it can be pressed; without `state` there is nothing to open. */
function wordsOf(kind: (typeof KINDS)[keyof typeof KINDS], state: TalkState | undefined, why: string | undefined) {
  const { name, key } = kind;
  if (!state) return { label: name, hint: why ? `${name}: ${why}` : name, off: true, count: 0 };
  const count = state.count ?? 0;
  const off = state.why !== undefined;
  return {
    label: `${name}, ${state.said ?? kind.said(count)}`,
    hint: off ? `${name}: ${state.why}` : `${name} (${key})`,
    off,
    count,
  };
}

function Talk(props: { kind: keyof typeof KINDS; state: TalkState | undefined; why: string | undefined }) {
  const { state, why } = props;
  const kind = KINDS[props.kind];
  const { label, hint, off, count } = wordsOf(kind, state, why);
  return (
    // `aria-disabled` keeps it in the tab order, so that its reason can be read.
    <button
      type="button"
      className={`icon-btn talk is-${props.kind}${state?.lit ? ' is-lit' : ''}`}
      aria-label={label}
      aria-expanded={state?.expanded}
      aria-disabled={off}
      {...tip(hint)}
      onClick={() => !off && state && moved(state.onToggle)}
    >
      <Icon name={kind.icon} />
      <ShortLabel text={kind.name} />
      {count > 0 && (
        <span className="count-dot" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
}

export function TalkButtons(props: {
  comments?: TalkState | undefined;
  findings?: TalkState | undefined;
  /** While neither opens anything: why, unless the view is still on its way. */
  why?: string | undefined;
  /** What else stands with them. */
  children?: ReactNode;
}) {
  const { comments, findings, why = comments || findings ? undefined : ON_A_SCREEN, children } = props;
  return (
    <nav className="rv-loop" aria-label="Comments and findings" data-part="loop">
      <Talk kind="comments" state={comments} why={why} />
      <Talk kind="findings" state={findings} why={why} />
      {children}
    </nav>
  );
}
