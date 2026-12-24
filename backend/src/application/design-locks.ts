/* Screen locks while an agent edits (decision 006): one holder per screen, 45 seconds unless
   renewed. Transient, so kept in this process's memory: one backend instance per installation
   (decision 026), and a restart only ends locks early. */
import type { DesignLockResponse } from '@beetle-design/contracts';

export type Lock = DesignLockResponse;

export interface Holder {
  /** The credential: token:<id>, local or user:<id>. */
  by: string;
  /** The agent's own name, or the credential's. */
  agent: string;
}

export const lockSeconds = 45;

/** What locks are held on: a design, or one direction of it (a space is in no project id). */
export const lockKey = (project: string, direction: string | undefined) =>
  direction === undefined ? project : `${project} ${direction}`;

export interface DesignLocks {
  /** Takes or renews the lock; answers the other holder's lock when someone else holds it. */
  take(
    project: string,
    screen: string,
    holder: Holder,
    now: Date,
  ): { ok: true; lock: Lock } | { ok: false; lock: Lock };
  release(project: string, screen: string, holder: Holder, now: Date): void;
  /** The live lock on a screen, if any. */
  holder(project: string, screen: string, now: Date): Lock | undefined;
  held(project: string, now: Date): Lock[];
}

const same = (lock: Lock, holder: Holder) => lock.by === holder.by && lock.agent === holder.agent;

export function designLocks(): DesignLocks {
  const projects = new Map<string, Map<string, Lock>>();
  const live = (project: string, now: Date) => {
    const screens = projects.get(project);
    if (!screens) return undefined;
    for (const [screen, lock] of screens) if (Date.parse(lock.expiresAt) <= now.getTime()) screens.delete(screen);
    if (!screens.size) projects.delete(project);
    return screens.size ? screens : undefined;
  };
  return {
    take(project, screen, holder, now) {
      const current = live(project, now)?.get(screen);
      if (current && !same(current, holder)) return { ok: false, lock: current };
      const lock: Lock = {
        screen,
        agent: holder.agent,
        by: holder.by,
        since: current?.since ?? now.toISOString(),
        expiresAt: new Date(now.getTime() + lockSeconds * 1000).toISOString(),
      };
      const screens = projects.get(project) ?? new Map<string, Lock>();
      screens.set(screen, lock);
      projects.set(project, screens);
      return { ok: true, lock };
    },
    release(project, screen, holder, now) {
      const screens = live(project, now);
      const current = screens?.get(screen);
      if (current && same(current, holder)) screens?.delete(screen);
    },
    holder(project, screen, now) {
      return live(project, now)?.get(screen);
    },
    held(project, now) {
      return [...(live(project, now)?.values() ?? [])].sort((a, b) => (a.screen < b.screen ? -1 : 1));
    },
  };
}
