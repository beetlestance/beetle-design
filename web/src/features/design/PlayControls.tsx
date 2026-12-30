/* Play's controls, floating above the bottom bar while it is on (StageBar.tsx): Back, Restart, how
   far through a flow's steps with Show me, View as, and Full screen. In full screen, Back, Restart,
   the steps and the way out stay. */
import { useEffect, useRef } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon, type IconName } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { useShortcutSettings } from '../../components/settings.js';
import { ariaKey } from '../../components/shortcuts.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { Play } from './usePlay.js';
import { moving } from '../../components/boardMoves.js';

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

/** After a press that left a screen, the button says where it goes back to. */
function Back({ play, keys }: { play: Play; keys: string }) {
  const settings = useShortcutSettings();
  if (play.left)
    return (
      <button
        type="button"
        className="btn ghost"
        aria-keyshortcuts={ariaKey(keys, settings)}
        {...tip(`Back to ${play.left.from} (${keys})`)}
        onClick={play.back}
      >
        {`Back to ${play.left.from}`}
      </button>
    );
  return (
    <BarButton
      label="Back"
      icon="back"
      keys={keys}
      off={play.canBack ? undefined : 'nothing to go back to'}
      onPick={play.back}
    />
  );
}

interface PickProps {
  /** The chosen one's name, or what is picked from. */
  shown: string;
  label: string;
  hover: string;
  entries: MenuEntry[];
}

/** A menu of the bar that says what is chosen. */
function Pick({ shown, label, hover, entries }: PickProps) {
  return (
    <MenuButton
      className="dock-select play-pick"
      aria-label={label}
      hover={hover}
      menu={{ label: hover, entries, place: 'above', rests: true }}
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

/** Who the play is viewed as, where the design names two or more. */
function ActorPick({ play }: { play: Play }) {
  const { actors, actor, viewAs } = play;
  if (!actor) return null;
  return (
    <Pick
      shown={actor.name}
      label={`View as: ${actor.name}`}
      hover="View as"
      entries={entriesOf(actors, actor.id, viewAs)}
    />
  );
}

/** How far through the flow's steps, and the way to the next; at the last, that it is done. */
function Steps({ play }: { play: Play }) {
  const settings = useShortcutSettings();
  const { count, showing, showMe } = play.guide;
  if (!count) return null;
  if (count.done)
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
        role="switch"
        className="play-show"
        aria-checked={showing}
        aria-keyshortcuts={ariaKey('n', settings)}
        {...tip('Ring what to press at each step (n)')}
        onClick={showMe}
      >
        Show me
        <span className="switch" aria-hidden="true" />
      </button>
    </span>
  );
}

const Restart = ({ play }: { play: Play }) => (
  <BarButton
    label="Restart"
    icon="restart"
    keys="o"
    off={play.canRestart ? undefined : 'already at the start'}
    onPick={play.restart}
  />
);

export function PlayGroup({ play }: { play: Play }) {
  return (
    <>
      <Back play={play} keys="u" />
      <Restart play={play} />
      <Steps play={play} />
      <ActorPick play={play} />
      <BarButton label="Full screen" icon="fullScreen" keys="m" mark="full-screen" onPick={() => play.setFull(true)} />
    </>
  );
}

/** Play's keys, while it is on. Escape is its owner's, and `y` whoever can show the last move's. */
export function usePlayKeys(play: Play, run: boolean) {
  const keys = { u: play.back, o: play.restart, n: play.guide.showMe, m: moving(() => play.setFull(!play.full)) };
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
      <Restart play={play} />
      <Steps play={play} />
      <BarButton
        label="Leave full screen"
        icon="leaveFullScreen"
        hover="Leave full screen (Escape)"
        onPick={() => play.setFull(false)}
      />
    </div>
  );
}
