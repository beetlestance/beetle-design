/* Motion in Play: what each press and load moves, told to the viewer, and played again as its tools
   ask. A move between screens that is no longer kept is made again from the two pages. */
import { endOf, movedIn, ofPage, type Moved } from './motion-facts.js';
import { arrivingAt, gather, gathering, type Gathering, type Page } from './motion-gather.js';
import { viewOf } from './motion-moving.js';
import { namesOn } from './motion-named.js';
import type { Rate } from './motion-protocol.js';
import type { Doing, runner } from './motion-run.js';
import { timingTokens } from './motion-values.js';
import { writtenIn } from './motion-written.js';
import { conducting, settle } from './still.js';
import { moveIn } from './transition.js';
import type { Stage } from './motion.js';

/** The last move: its animations by row, and the two pages of a move between screens. */
interface Move {
  rows: Map<string, Animation[]>;
  from?: Page | undefined;
  to: Page;
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Telling {
  key: number;
  rate: Rate;
  say: Stage['say'];
  run: ReturnType<typeof runner>;
}

/** What a gathered move moved on the page it is on now. */
function readOf({ found, names }: Gathering, { payload }: Page): Moved {
  const { screenPath } = payload;
  // Read only for a move by named groups: it looks at every element.
  const named = [...found].some((a) => (viewOf(a)?.name ?? 'root') !== 'root');
  const sides = { before: names ?? new Map(), after: named ? namesOn(screenPath) : new Map() };
  return movedIn(found, screenPath, sides, { tokens: timingTokens(payload), written: writtenIn(screenPath) });
}

/** Tells what moved, and keeps it for the tools. */
function report({ parts, rows }: Moved, to: Page, { key, rate, say, run }: Telling): Move {
  say({ bd: 1, type: 'motion', key, asked: false, parts });
  const all = [...rows.values()].flat();
  const still = reduced();
  // For a reader who asks for less motion nothing moves by itself; its facts are read first.
  if (still) settle(all);
  else for (const animation of all) animation.playbackRate = rate;
  run.follow(all, { play: !still, time: still ? Math.max(0, ...all.map(endOf)) : 0, rate });
  return { rows, to };
}

/** The view transition on screen, for as long as it is there: a resized window ends it too. */
function watcher(ended: () => void) {
  let live: ViewTransition | undefined;
  return {
    on: () => live !== undefined,
    watch: (transition: ViewTransition) => {
      live = transition;
      void transition.finished.finally(() => {
        if (live !== transition) return;
        live = undefined;
        ended();
      });
    },
  };
}

/** Draws a page again to be seen in the same frame: a picture decoded later would blink. */
function whole(page: Page, draw: Stage['draw']) {
  draw(page);
  for (const image of document.images) image.decoding = 'sync';
}

/** Draws the page before again, then the one after with its motion; what starts is gathered. */
function redone({ from, to }: Move, draw: Stage['draw']) {
  if (!from) return undefined;
  conducting(true);
  whole(from, draw);
  // As the reader left it: its own entrances, played again, would be caught before they show.
  settle();
  const found = gathering();
  found.names = namesOn(from.payload.screenPath);
  const transition = moveIn(to.payload.move, () => whole(to, draw), true);
  return transition && { transition, found };
}

export function playIn({ shown, draw, say }: Stage, run: ReturnType<typeof runner>) {
  let rate: Rate = 1;
  let press: Gathering | undefined;
  let move: Move | undefined;
  const moving = watcher(run.unkeep);
  /** What to do once the move that is being made again is there; the latest the tools asked for. */
  let pending: Doing | undefined;
  const key = () => shown()?.payload.key ?? 0;

  function release() {
    pending = undefined;
    if (move) run.release(move.rows, false);
  }

  const tell = (moved: Moved, to: Page, from?: Page) =>
    void (move = { ...report(moved, to, { key: key(), rate, say, run }), from });

  /** A press in a page that runs: what starts with it moving is a move, or the start of one. */
  function pressed() {
    const at = shown();
    if (!at?.payload.run) return;
    release();
    const mine = (press = gathering());
    setTimeout(() => {
      // A page that has loaded since has taken the press with it.
      if (press !== mine) return;
      gather(mine);
      const read = readOf(mine, at);
      // A press that moves nothing leaves the last move listed.
      if (read.parts.length > 0) tell(read, at);
    });
  }

  /** Before the next page is drawn; what is returned is called once it moves. */
  function loading(next: Page): (transition: ViewTransition | undefined) => void {
    release();
    const at = shown();
    const arriving = arrivingAt(next, at, press);
    press = undefined;
    if (!next.payload.run || !at?.payload.run) move = undefined;
    if (!arriving) return () => undefined;
    const there = () => {
      if (key() !== next.payload.key) return;
      gather(arriving);
      tell(readOf(arriving, next), next, arriving.from);
    };
    return (transition) => {
      if (!transition) return there();
      moving.watch(transition);
      void transition.ready.then(there, there);
    };
  }

  /** A move between screens that is gone is made again. */
  function again(last: Move, doing: Doing) {
    pending = doing;
    const made = redone(last, draw);
    if (!made) return;
    moving.watch(made.transition);
    void made.transition.ready.then(() => {
      const asked = pending;
      pending = undefined;
      if (!asked || key() !== last.to.payload.key) return;
      gather(made.found);
      move = { ...last, rows: readOf(made.found, last.to).rows };
      run.run(move.rows, asked);
    });
  }

  function doing(message: Doing) {
    rate = message.rate;
    if (pending) pending = message;
    else if (!move) return;
    // A view transition takes its animations with it when it ends.
    else if (!moving.on() && [...move.rows.values()].flat().some(ofPage)) again(move, message);
    else run.run(move.rows, message);
  }

  return { pressed, loading, release, doing, goAt: (next: Rate) => void (rate = next) };
}
