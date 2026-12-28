/* Compare with design in Review (`with=beside`, `alone`, `swipe` or `opacity` in the link): whether
   it is on, the way of comparing and the dock's choices for it. */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FloatingBar } from '../../../components/FloatingBar.js';
import { Icon } from '../../../components/Icon.js';
import { useSides } from '../../sides/context.js';
import { WITH_PARAM } from '../../sides/links.js';
import { useSwipeHandle } from '../compare/SwipeHandle.js';
import type { Tray } from '../Dock.js';
import type { ScreenState } from '../ReviewBody.js';
import { withChange } from '../ScreenTabs.js';

export type AgainstMode = 'beside' | 'alone' | 'swipe' | 'opacity';

/** In the drawn order. Difference cannot be: the design is a live page, not a picture. */
const MODES: Tray['options'] = [
  { key: 'beside', label: 'Beside', icon: 'beside', title: 'Beside (b): one next to the other', disabled: false },
  { key: 'alone', label: 'Alone', icon: 'alone', title: 'Alone (b): the implementation alone', disabled: false },
  {
    key: 'swipe',
    label: 'Swipe',
    icon: 'swipe',
    title: 'Swipe (b): the design left of a line, the implementation right of it',
    disabled: false,
  },
  {
    key: 'opacity',
    label: 'Opacity',
    icon: 'skins',
    title: 'Opacity (b): the implementation fading over the design',
    disabled: false,
  },
  {
    key: 'diff',
    label: 'Difference',
    icon: 'diff',
    title: 'Difference: the design is a live page, not a picture, so its pixels cannot be compared',
    disabled: true,
  },
];

const ON = MODES.filter((m) => !m.disabled).map((m) => m.key as AgainstMode);

export function useWithDesign() {
  const [params, setParams] = useSearchParams();
  const sides = useSides();
  const [opacity, setOpacity] = useState(0.5);
  const handle = useSwipeHandle(50);
  const value = params.get(WITH_PARAM);
  const mode = ON.find((id) => id === value) ?? 'beside';
  const pick = (next: AgainstMode | undefined) =>
    setParams(withChange(params, { [WITH_PARAM]: next }), { replace: next !== undefined });
  const tray: Tray = {
    label: 'Comparison with design (b)',
    options: MODES,
    shown: mode,
    onPick: (key) => pick(key as AgainstMode),
  };
  // A project with one side has nothing to compare with, whatever the link says.
  const on = value !== null && sides.both;
  return { on, mode, pick, next: ON[(ON.indexOf(mode) + 1) % ON.length], tray, opacity, setOpacity, handle };
}

export type WithDesign = ReturnType<typeof useWithDesign>;

const OVERLAID = 'Comment in Beside: here the two pictures share one place';

/** Why neither picture takes a comment: a press moves the divider, or lands on both at once. Without
    a screenshot the design stands alone in every way of comparing. */
export function commentOff({ against, sel, model }: ScreenState) {
  const overlaid = against.mode === 'swipe' || against.mode === 'opacity';
  const pictured = sel.shot !== undefined && model.revision.cleared === undefined;
  return against.on && overlaid && pictured ? { name: `Comment: ${OVERLAID}`, why: OVERLAID } : undefined;
}

/** The slider over Opacity's button: how strongly the implementation shows over the design. */
export function OpacityRange({ against }: { against: WithDesign }) {
  return (
    <FloatingBar anchor='.cmpbar .seg [aria-pressed="true"]' label="Opacity">
      <Icon name="side-design" />
      <input
        className="sd-range"
        type="range"
        min={0}
        max={100}
        value={Math.round(against.opacity * 100)}
        aria-label="Implementation over the design"
        onChange={(event) => against.setOpacity(Number(event.target.value) / 100)}
      />
      <Icon name="side-impl" />
    </FloatingBar>
  );
}
