/* The checks a sweep is to make, in the order they are made. */
import { openness } from './open-screens.js';

/** Checks still to be made. */
interface Line<Job> {
  /** Without one it is of every screen. */
  screen?: string;
  jobs: Job[];
  /** Its checks at work. */
  going: number;
}

/** What goes first: a screen someone has open, then the line of every screen, then screens in their
    order, those with nothing at work before those with. */
const rank = (project: string, { screen, going }: Line<unknown>) => {
  if (screen === undefined) return 1;
  return openness(project, screen) || (going > 0 ? -1 : 0);
};

/** The checks to be made, as they become known: some can be at work while the rest are asked about. */
export function waitingLines<Job>(project: string) {
  const lines: Line<Job>[] = [];
  let ended = false;
  let sleeping: (() => void)[] = [];
  const wake = () => {
    const woken = sleeping;
    sleeping = [];
    for (const go of woken) go();
  };
  /** Chosen when one is wanted: a screen may be opened while the pass goes on. */
  function best() {
    const waiting = lines.filter((line) => line.jobs.length > 0);
    const ranks = waiting.map((line) => rank(project, line));
    return waiting[ranks.indexOf(Math.max(...ranks))];
  }
  return {
    add(screen: string | undefined, job: Job) {
      const line = lines.find((one) => one.screen === screen);
      if (line) line.jobs.push(job);
      else lines.push({ ...(screen === undefined ? {} : { screen }), jobs: [job], going: 0 });
      wake();
    },
    end() {
      ended = true;
      wake();
    },
    async next() {
      for (;;) {
        const line = best();
        const job = line?.jobs.shift();
        if (line && job) return { line, job };
        if (ended) return undefined;
        await new Promise<void>((go) => sleeping.push(go));
      }
    },
  };
}
