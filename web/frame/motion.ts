/* Motion in the live frame. In Play (motion-play.ts): what moved, and playing it again. In Inspect:
   what one part, or the page, can do, made when it is first played. */
import type { Page } from './motion-gather.js';
import { motionOf, type Recipes } from './motion-of.js';
import { playIn } from './motion-play.js';
import type { MotionFromFrame, MotionToFrame } from './motion-protocol.js';
import { restIn } from './motion-rest.js';
import { runner, type Doing } from './motion-run.js';

export type { Page };

export interface Stage {
  shown: () => Page | undefined;
  /** Draws a page again, at once. */
  draw: (page: Page) => void;
  say: (message: MotionFromFrame) => void;
}

export function motionIn(stage: Stage) {
  const { shown, say } = stage;
  const key = () => shown()?.payload.key ?? 0;
  const run = runner((at) => say({ bd: 1, type: 'motion-at', key: key(), ...at }));
  const play = playIn(stage, run);
  /** Inspect: how to play each row, and what is made of them so far. */
  let asked: Recipes | undefined;
  let made = new Map<string, Animation[]>();

  function unmake() {
    run.release(made, true);
    made = new Map();
  }

  function inspected(recipes: Recipes, doing: Doing) {
    for (const [id, make] of recipes.play) {
      if ((doing.part === null || doing.part === id) && !made.has(id)) made.set(id, make());
    }
    run.run(made, doing);
  }

  function heard(message: MotionToFrame) {
    const at = shown()?.payload;
    if (!at || message.key !== at.key) return;
    if (message.type === 'motion-rate') return play.goAt(message.rate);
    if (message.type === 'motion-do') return asked ? inspected(asked, message) : play.doing(message);
    if (!at.inspect) return;
    unmake();
    asked = motionOf(at, message);
    say({ bd: 1, type: 'motion', key: at.key, asked: true, parts: asked.parts });
  }

  /** Before the next page is drawn; what is returned is called once it moves. */
  function loading(next: Page) {
    unmake();
    asked = undefined;
    return play.loading(next);
  }

  // Before the listeners that hear a press or let go.
  restIn(run.resting, play.release);
  document.addEventListener('click', play.pressed, true);
  // The tools' hold on a move is let go as soon as the page is used.
  document.addEventListener('pointerdown', () => shown()?.payload.run && play.release(), true);

  return { heard, loading };
}
