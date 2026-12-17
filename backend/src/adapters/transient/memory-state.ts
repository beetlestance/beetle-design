/* The default transient state: process memory, lost on restart. Pending logins are held up to a
   fixed number; rate limits keep one window per client. */
import type { LoginTransactions, PendingLogin, RateLimiter, TransientState } from '../../ports/transient-state.js';
import { stateDigest, sameDigest } from './state-digest.js';

/** The most sign-ins one process holds between start and callback. */
export const pendingLogins = 1024;
/** Above this many clients, old windows are dropped on the next attempt. */
const windowsKept = 10_000;

export function memoryLogins(now: () => number): LoginTransactions {
  const pending = new Map<string, { login: PendingLogin; digest: string }>();
  return {
    async begin(key, login, replaces) {
      const at = now();
      for (const [k, held] of pending) if (held.login.expires <= at) pending.delete(k);
      if (replaces) pending.delete(replaces);
      if (pending.size >= pendingLogins) return false;
      pending.set(key, { login, digest: stateDigest(login.state) });
      return true;
    },
    async consume(key, state) {
      const held = pending.get(key);
      if (!held || !sameDigest(held.digest, stateDigest(state))) return undefined;
      pending.delete(key);
      return held.login;
    },
    async discard(key) {
      pending.delete(key);
    },
  };
}

/** A fixed-window counter per client address, so one client cannot lock out another. */
export function memoryLimiter(limit: number, windowMs: number, now: () => number): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    async allow(client) {
      const at = now();
      // Bounded: old windows are dropped whenever the map grows.
      if (windows.size > windowsKept) for (const [key, w] of windows) if (at - w.start >= windowMs) windows.delete(key);
      const current = windows.get(client);
      if (!current || at - current.start >= windowMs) {
        windows.set(client, { start: at, count: 1 });
        return true;
      }
      current.count++;
      return current.count <= limit;
    },
  };
}

export function memoryState(now: () => number): TransientState {
  const limiters = new Map<string, RateLimiter>();
  const limiter = (name: string, limit: number, windowMs: number) => {
    const known = limiters.get(name) ?? memoryLimiter(limit, windowMs, now);
    limiters.set(name, known);
    return known;
  };
  return {
    logins: memoryLogins(now),
    limiter,
    describe: () => 'Sign-in transactions and rate limits are kept in process memory.',
    close: async () => undefined,
  };
}
