/* Plays, pauses and seeks the animations of one move, by row, at the tools' speed. A move between
   screens is a view transition, which takes its animations with it when it ends: a paused animation
   on the transition itself keeps it while the tools are on it. */
import { ALONG, endOf, ofPage } from './motion-facts.js';
import { effectOf } from './motion-moving.js';
import type { MotionFromFrame, MotionToFrame, Rate } from './motion-protocol.js';
import { conducting } from './still.js';

export type Doing = Extract<MotionToFrame, { type: 'motion-do' }>;
export type At = Omit<Extract<MotionFromFrame, { type: 'motion-at' }>, 'bd' | 'type' | 'key'>;

/** Sets one animation where the command says, and going or not. */
function set(animation: Animation, { time, play, rate }: Doing) {
  animation.playbackRate = rate;
  animation.pause();
  animation.currentTime = time ?? 0;
  if (!play) return;
  // `play` on an ended animation starts it over.
  if (time !== null && time >= endOf(animation)) animation.finish();
  else animation.play();
}

export function runner(said: (at: At) => void) {
  /** Counts the commands, so that an older one's end says nothing. */
  let turn = 0;
  let keeper: Animation | undefined;

  const unkeep = () => {
    keeper?.cancel();
    keeper = undefined;
  };

  function keep(animations: Animation[]) {
    if (keeper || !animations.some(ofPage)) return;
    keeper = document.documentElement.animate([], { duration: 1, pseudoElement: '::view-transition' });
    keeper.pause();
  }

  /** Says where the line is now, and again when what goes has ended. */
  function follow(animations: Animation[], doing: { play: boolean; time: number; rate: Rate }, again?: () => void) {
    const mine = ++turn;
    const playing = doing.play && animations.length > 0;
    said({ playing, time: doing.time, rate: doing.rate });
    if (!playing) return;
    // One that is taken off the page ends by rejecting.
    const ended = animations.map((a) => a.finished.catch(() => undefined));
    void Promise.all(ended).then(() => {
      if (mine !== turn) return;
      if (again) return again();
      said({ playing: false, time: Math.max(0, ...animations.map(endOf)), rate: doing.rate });
      unkeep();
    });
  }

  function run(rows: Map<string, Animation[]>, doing: Doing) {
    conducting(true);
    const one = (id: string) => rows.get(id) ?? [];
    const chosen = doing.part === null ? [...rows.values()].flat() : [...one(doing.part), ...one(ALONG)];
    const others = [...rows.values()].flat().filter((a) => !chosen.includes(a));
    keep([...chosen, ...others]);
    // What is not chosen is shown where the move leaves it.
    for (const animation of others) animation.finish();
    for (const animation of chosen) set(animation, doing);
    const again = doing.loop ? () => run(rows, { ...doing, time: null, play: true }) : undefined;
    follow(chosen, { play: doing.play, time: doing.time ?? 0, rate: doing.rate }, again);
  }

  /** Hands the page back: a move ends, and what was made to show one is taken off. */
  function release(rows: Map<string, Animation[]>, made: boolean) {
    turn++;
    unkeep();
    for (const animation of [...rows.values()].flat()) {
      if (made) animation.cancel();
      else if (effectOf(animation)?.target?.isConnected && animation.playState === 'paused') animation.finish();
    }
    conducting(false);
  }

  return { run, follow, release };
}
