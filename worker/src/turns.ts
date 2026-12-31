/* Whose turn it is on the browser's pages. One project has them at a time. A job asks for one page at
   a time and gives it back after each drawing, so what someone waits for goes between two drawings of
   the work nobody waits for. */
import { QUIET_MS } from '@beetle-design/contracts/render';
import { canOverlap, lanes } from './meter.js';

/** `soon` is for someone who waits, on any page. `first` is too, on the page that keeps what it has
    read of a version. `work` is what nobody waits for. */
export type Want = 'soon' | 'first' | 'work';
interface Turn {
  scope: string;
  want: Want;
  start: (page: number) => void;
}

interface Around {
  /** Whether a second page of this project can be used: its browser is up. */
  ready: (scope: string) => boolean;
  /** Whether no turn may start for now. */
  halted: () => boolean;
  taken: () => void;
  emptied: () => void;
}

/** One more than the work may have, so that someone who waits need not wait for a drawing to end. */
const most = () => lanes() + 1;

/** The page a turn can have now, if any. Work leaves the first to those who wait, while it can. */
function pageFor(want: Want, running: ReadonlyMap<number, { want: Want }>): number | undefined {
  if (running.size >= most()) return undefined;
  if (want !== 'work' && !running.has(0)) return 0;
  if (want === 'first') return undefined;
  const working = [...running.values()].filter((turn) => turn.want === 'work').length;
  if (want === 'work' && working >= lanes()) return undefined;
  for (let page = 1; page < most(); page++) if (!running.has(page)) return page;
  return 0;
}

export function turns({ ready, halted, taken, emptied }: Around) {
  const pending: Turn[] = [];
  /** Each page in use, by its number, with what for and since when. */
  const running = new Map<number, { want: Want; since: number }>();
  let runningScope: string | undefined;
  // After two turns ahead of their place, the oldest that can have a page goes.
  let passed = 0;

  /** The turns of the project at the head of the line that can start now, in order. */
  function* startable() {
    const scope = pending[0]?.scope;
    if (scope === undefined) return;
    if (running.size && (scope !== runningScope || !ready(scope) || !canOverlap())) return;
    for (const [index, turn] of pending.entries()) {
      if (turn.scope !== scope) return;
      const page = pageFor(turn.want, running);
      if (page !== undefined) yield { index, page, waits: turn.want !== 'work' };
    }
  }

  function nextTurn() {
    let oldest: { index: number; page: number } | undefined;
    for (const found of startable()) {
      if (found.waits && passed < 2) return found;
      oldest ??= found;
      if (passed >= 2) break;
    }
    return oldest;
  }

  function advance() {
    while (!halted()) {
      const found = nextTurn();
      if (!found) return;
      const [next] = pending.splice(found.index, 1) as [Turn];
      passed = found.index === 0 ? 0 : passed + 1;
      runningScope = next.scope;
      taken();
      running.set(found.page, { want: next.want, since: Date.now() });
      next.start(found.page);
    }
  }

  return {
    advance,
    take: (scope: string, want: Want) =>
      new Promise<number>((start) => {
        pending.push({ scope, want, start });
        advance();
      }),
    give(page: number) {
      running.delete(page);
      if (!running.size) emptied();
      advance();
    },
    /** A page held longer than any job may be quiet is stuck, not busy. */
    atWork: () => [...running.values()].every(({ since }) => Date.now() - since < QUIET_MS),
  };
}
