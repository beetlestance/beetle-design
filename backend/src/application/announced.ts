/* The one place a stored change is announced to open pages: the stores every write goes through,
   whoever asked for it (the page, MCP, the command). A write that throws or is refused says nothing. */
import type { LiveChange } from '@beetle-design/contracts';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import type { DesignStore } from '../ports/design-store.js';
import type { DirectionStore } from '../ports/direction-store.js';
import type { ResultStore } from '../ports/result-store.js';
import { lockSeconds, type DesignLocks } from './design-locks.js';
import type { LiveFeed } from './live-feed.js';

/** Answers what the write did, once it has said `changes` for it where it took. */
async function after<T>(
  feed: LiveFeed,
  project: string,
  work: Promise<T>,
  changes: (done: T) => LiveChange[],
): Promise<T> {
  const done = await work;
  feed.publish(project, ...changes(done));
  return done;
}

const when =
  <T>(took: boolean | ((done: T) => boolean), ...changes: LiveChange[]) =>
  (done: T) =>
    (typeof took === 'boolean' ? took : took(done)) ? changes : [];

export function announcedDesigns(store: DesignStore, feed: LiveFeed): DesignStore {
  return {
    ...store,
    create: (project, version) =>
      after(
        feed,
        project.id,
        store.create(project, version),
        when((d) => d === 'created', 'design'),
      ),
    append: (project, base, version) =>
      after(
        feed,
        project,
        store.append(project, base, version),
        when((d) => d === 'appended', 'design'),
      ),
    name: (project, base, message) =>
      after(
        feed,
        project,
        store.name(project, base, message),
        when((d) => d === 'done', 'design'),
      ),
  };
}

export function announcedDirections(store: DirectionStore, feed: LiveFeed): DirectionStore {
  return {
    ...store,
    create: (project, next, limit) =>
      after(
        feed,
        project,
        store.create(project, next, limit),
        when((d) => d === 'created', 'directions'),
      ),
    append: (project, id, base, next) =>
      after(
        feed,
        project,
        store.append(project, id, base, next),
        when((d) => d === 'appended', 'directions'),
      ),
    close: (project, id, by, at) =>
      after(
        feed,
        project,
        store.close(project, id, by, at),
        when((d) => d === 'closed_now', 'directions'),
      ),
    use: (project, used, use) =>
      after(
        feed,
        project,
        store.use(project, used, use),
        when((d) => d === 'used', 'directions', 'design'),
      ),
    // Its comments go with it.
    remove: (project, id, record) =>
      after(
        feed,
        project,
        store.remove(project, id, record),
        when((d) => d === 'removed', 'directions', 'review'),
      ),
  };
}

/** A direction's comments are counted in the list of directions too. */
const ofComments = (direction: string | undefined): LiveChange[] =>
  direction === undefined ? ['review'] : ['review', 'directions'];

type Comments = Pick<DesignReviewStore, 'add' | 'change' | 'remove'>;

function announcedComments(store: DesignReviewStore, feed: LiveFeed): Comments {
  return {
    add: (project, comment, limit, direction) =>
      after(feed, project, store.add(project, comment, limit, direction), (d) =>
        d === 'added' ? ofComments(direction) : [],
      ),
    change: (project, id, change, direction) =>
      after(feed, project, store.change(project, id, change, direction), (d) =>
        d.kind === 'changed' ? ofComments(direction) : [],
      ),
    remove: (project, id, removing, direction) =>
      after(feed, project, store.remove(project, id, removing, direction), (d) =>
        d.kind === 'removed' ? ofComments(direction) : [],
      ),
  };
}

export function announcedReviews(store: DesignReviewStore, feed: LiveFeed): DesignReviewStore {
  const done = when((d: 'done' | 'missing' | 'full' | 'changed') => d === 'done', 'review');
  const always = when(true, 'review');
  return {
    ...store,
    ...announcedComments(store, feed),
    approveParts: (project, approvals, decisions) =>
      after(feed, project, store.approveParts(project, approvals, decisions), done),
    clearParts: (project, parts, decisions) =>
      after(feed, project, store.clearParts(project, parts, decisions), always),
    decide: (project, decision) => after(feed, project, store.decide(project, decision), done),
    clear: (project, screen) => after(feed, project, store.clear(project, screen), always),
    clearState: (project, at, split) => after(feed, project, store.clearState(project, at, split), done),
    sort: (project, sorted, limit) => after(feed, project, store.sort(project, sorted, limit), done),
    unsort: (project, id) => after(feed, project, store.unsort(project, id), always),
  };
}

/** Only comparisons change what a page is answered; a browser keeps checks all the while. */
export function announcedResults(store: ResultStore, feed: LiveFeed): ResultStore {
  return {
    ...store,
    keep: (project, results, at) =>
      after(
        feed,
        project,
        store.keep(project, results, at),
        when((d) => d === 'done' && results.some((r) => r.name.startsWith('s|')), 'comparisons'),
      ),
  };
}

/** A lock is taken, given up, or runs out by itself; each changes who is said to be editing. A
    renewal changes nothing seen. */
export function announcedLocks(locks: DesignLocks, feed: LiveFeed): DesignLocks {
  const ends = new Map<string, NodeJS.Timeout>();
  // What a lock is held on is a project, or `project direction`.
  const say = (held: string) => feed.publish(held.split(' ')[0] as string, 'design', 'directions');
  const forget = (key: string) => {
    clearTimeout(ends.get(key));
    ends.delete(key);
  };
  return {
    ...locks,
    take(held, screen, holder, now) {
      const taken = locks.take(held, screen, holder, now);
      if (!taken.ok) return taken;
      const key = `${held} ${screen}`;
      forget(key);
      const runOut = () => {
        ends.delete(key);
        say(held);
      };
      ends.set(key, setTimeout(runOut, (lockSeconds + 1) * 1000).unref());
      if (taken.lock.since === now.toISOString()) say(held);
      return taken;
    },
    release(held, screen, holder, now) {
      const before = locks.holder(held, screen, now);
      locks.release(held, screen, holder, now);
      if (!before || locks.holder(held, screen, now)) return;
      forget(`${held} ${screen}`);
      say(held);
    },
  };
}
