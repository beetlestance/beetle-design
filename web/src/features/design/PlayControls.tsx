/* Play's controls, floating above the bottom bar while it is on (StageBar.tsx): Back, Restart, the
   design's flows, View as, how far through a flow's steps with Show me, and Full screen; after a
   move, Replay and its speed. In full screen, only Back and the way out stay. */
import { useEffect, useRef } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon, type IconName } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { useShortcutSettings } from '../../components/settings.js';
import { ariaKey } from '../../components/shortcuts.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { unshown, useStillness } from './moves.js';
import type { Play } from './usePlay.js';

const SPEEDS: [number, string][] = [
  [1, '1×'],
  [2, '½×'],
  [4, '¼×'],
];

interface ButtonProps {
  label: string;
  icon: IconName;
  onPick: () => void;
  /** Its key's default name. */
  keys?: string | undefined;
  /** Why it is off. */
  off?: string | undefined;
  /** The hover label, where it says more than the name and key. */
  hover?: string | undefined;
  mark?: 'full-screen' | undefined;
}

function BarButton({ label, icon, onPick, keys, off, hover, mark }: ButtonProps) {
  const settings = useShortcutSettings();
  const said = hover ?? (keys ? `${label} (${keys})` : label);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      aria-disabled={off === undefined ? undefined : true}
      aria-keyshortcuts={keys ? ariaKey(keys, settings) : undefined}
      data-full-screen={mark === 'full-screen' ? '' : undefined}
      {...tip(off === undefined ? said : `${label}: ${off}`)}
      onClick={() => off === undefined && onPick()}
    >
      <Icon name={icon} />
    </button>
  );
}

const Back = ({ play, keys }: { play: Play; keys?: string | undefined }) => (
  <BarButton
    label="Back"
    icon="back"
    keys={keys}
    off={play.canBack ? undefined : 'nothing to go back to'}
    onPick={play.back}
  />
);

interface PickProps {
  /** The chosen one's name, or what is picked from. */
  shown: string;
  label: string;
  hover: string;
  heading: string;
  entries: MenuEntry[];
}

/** A menu of the bar that says what is chosen. */
function Pick({ shown, label, hover, heading, entries }: PickProps) {
  return (
    <MenuButton
      className="dock-select play-pick"
      aria-label={label}
      hover={hover}
      menu={{ heading, entries, place: 'above', rests: true }}
    >
      <span className="play-name">{shown}</span>
      <Icon name="down" />
    </MenuButton>
  );
}

const entriesOf = (
  list: readonly { id: string; name: string }[],
  chosen: string | undefined,
  onPick: (id: string) => void,
): MenuEntry[] => list.map(({ id, name }) => ({ id, name, checked: id === chosen, onPick: () => onPick(id) }));

function FlowPick({ play }: { play: Play }) {
  const { flows, flow, pick } = play;
  return (
    <Pick
      shown={flow?.name ?? 'Flows'}
      label={flow ? `Flow: ${flow.name}` : 'Flows'}
      hover="Flow"
      heading="Flows"
      entries={entriesOf(flows, flow?.id, pick)}
    />
  );
}

/** Who the play is viewed as, where the design names two or more. */
function ActorPick({ play }: { play: Play }) {
  const { actors, actor, viewAs } = play;
  if (!actor) return null;
  return (
    <Pick
      shown={actor.name}
      label={`View as: ${actor.name}`}
      hover="View as"
      heading="View as"
      entries={entriesOf(actors, actor.id, viewAs)}
    />
  );
}

/** How far through the flow's steps, and the way to the next; at the last, that it is done. */
function Steps({ play }: { play: Play }) {
  const settings = useShortcutSettings();
  const { count, showMe } = play.guide;
  if (!count) return null;
  if (count.at === count.of)
    return (
      <span className="play-steps play-done" role="status">
        <Icon name="approve" />
        Done
      </span>
    );
  return (
    <span className="play-steps">
      <span role="status">{`${count.at} of ${count.of}`}</span>
      <button
        type="button"
        className="btn ghost"
        aria-keyshortcuts={ariaKey('n', settings)}
        {...tip('Show the next step (n)')}
        onClick={showMe}
      >
        Show me
      </button>
    </span>
  );
}

export function PlayGroup({ play }: { play: Play }) {
  return (
    <>
      <Back play={play} keys="u" />
      <BarButton
        label="Restart"
        icon="restart"
        keys="o"
        off={play.canRestart ? undefined : 'already at the start'}
        onPick={play.restart}
      />
      {play.flows.length > 0 && <FlowPick play={play} />}
      <ActorPick play={play} />
      <Steps play={play} />
      <BarButton label="Full screen" icon="fullScreen" keys="m" mark="full-screen" onPick={() => play.setFull(true)} />
    </>
  );
}

function Speed({ play, off }: { play: Play; off: string | undefined }) {
  const said = SPEEDS.find(([pace]) => pace === play.pace)?.[1] ?? '1×';
  if (off !== undefined)
    return (
      <button
        type="button"
        className="dock-select play-pick"
        aria-label={`Replay speed: ${said}`}
        aria-disabled="true"
        {...tip(`Replay speed: ${off}`)}
      >
        {said}
        <Icon name="down" />
      </button>
    );
  const entries: MenuEntry[] = SPEEDS.map(([pace, name]) => ({
    id: String(pace),
    name,
    checked: pace === play.pace,
    onPick: () => play.setPace(pace),
  }));
  return (
    <MenuButton
      className="dock-select play-pick"
      aria-label={`Replay speed: ${said}`}
      hover="Replay speed"
      menu={{ heading: 'Speed', entries, place: 'above', rests: true }}
    >
      {said}
      <Icon name="down" />
    </MenuButton>
  );
}

/** Replay and speed, for the last move. */
export function MoveGroup({ play }: { play: Play }) {
  const still = useStillness();
  const { last } = play;
  if (!last) return null;
  const off = still ?? unshown(play.design, last);
  return (
    <>
      <BarButton label="Replay the last move" icon="replay" keys="y" off={off} onPick={() => play.show(last)} />
      <Speed play={play} off={off} />
    </>
  );
}

/** Play's keys, while it is on. Escape is its owner's. */
export function usePlayKeys(play: Play, run: boolean) {
  const still = useStillness();
  const { last } = play;
  const replay = () => last && (still ?? unshown(play.design, last)) === undefined && play.show(last);
  const keys = { u: play.back, o: play.restart, y: replay, n: play.guide.showMe, m: () => play.setFull(!play.full) };
  useReviewKeys(run ? keys : {});
}

/** The pill over a page in full screen. Focus comes to the way out, and goes back to Full screen. */
export function FullPill({ play }: { play: Play }) {
  const pill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pill.current?.querySelector<HTMLElement>('[aria-label="Leave full screen"]')?.focus();
    return () => void setTimeout(() => document.querySelector<HTMLElement>('[data-full-screen]')?.focus());
  }, []);
  return (
    <div ref={pill} className="rv-dock play-pill" role="group" aria-label="Full screen">
      <Back play={play} keys="u" />
      <BarButton
        label="Leave full screen"
        icon="leaveFullScreen"
        hover="Leave full screen (Escape)"
        onPick={() => play.setFull(false)}
      />
    </div>
  );
}
