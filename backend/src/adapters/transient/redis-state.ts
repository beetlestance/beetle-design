/* Transient state in Redis, shared by every process that uses the same prefix. Each operation is
   one Lua script, so it is atomic on the server: a login is taken at most once, and a counter and
   its expiry are set together. A failed command answers TransientStateUnavailable; nothing falls
   back to memory. Keys: `<prefix>:login:<digest of the cookie>`, `<prefix>:rate:<limiter>:<client>`. */
import {
  TransientStateUnavailable,
  type LoginTransactions,
  type PendingLogin,
  type RateLimiter,
  type TransientState,
} from '../../ports/transient-state.js';
import { describeRedis, redisErrorCode, type RedisConnection, type RedisSettings } from './redis-client.js';
import { loginKey, stateDigest } from './state-digest.js';

/** Stores the login (KEYS[1]) with its state digest and expiry, after dropping KEYS[2] if given. */
export const holdScript = `
if KEYS[2] then redis.call('DEL', KEYS[2]) end
redis.call('HSET', KEYS[1], 'digest', ARGV[1], 'login', ARGV[2])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 1`;

/** Returns and deletes the login only when the state digest matches. */
export const takeScript = `
if redis.call('HGET', KEYS[1], 'digest') ~= ARGV[1] then return false end
local login = redis.call('HGET', KEYS[1], 'login')
redis.call('DEL', KEYS[1])
return login`;

/** Counts an attempt; the first one in a window starts its expiry (as does a key that lost it). */
export const countScript = `
local n = redis.call('INCR', KEYS[1])
if n == 1 or redis.call('PTTL', KEYS[1]) == -1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return n`;

export const dropScript = `redis.call('DEL', KEYS[1]) return 1`;

const longest = 3_600_000;

async function send(connection: RedisConnection, script: string, keys: string[], args: string[]) {
  try {
    return await connection.eval(script, { keys, arguments: args });
  } catch (error) {
    throw new TransientStateUnavailable(redisErrorCode(error));
  }
}

const text = (value: unknown, max: number) => typeof value === 'string' && value.length > 0 && value.length <= max;

type Stored = Partial<Record<keyof PendingLogin, unknown>>;

function parse(raw: unknown): Stored | undefined {
  if (typeof raw !== 'string' || raw.length > 4096) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null ? (value as Stored) : undefined;
  } catch {
    return undefined;
  }
}

/** A stored login, checked again: Redis is outside the process, so its answer is input. */
function readLogin(raw: unknown): PendingLogin | undefined {
  const { state, nonce, verifier, expires, returnTo } = parse(raw) ?? {};
  if (!text(state, 128) || !text(nonce, 128) || !text(verifier, 128) || !text(returnTo, 2200)) return undefined;
  if (typeof expires !== 'number' || !Number.isFinite(expires)) return undefined;
  return { state, nonce, verifier, expires, returnTo } as PendingLogin;
}

function redisLogins(connection: RedisConnection, prefix: string, now: () => number): LoginTransactions {
  const keyOf = (cookie: string) => `${prefix}:login:${loginKey(cookie)}`;
  return {
    async begin(key, login, replaces) {
      const ttl = Math.min(Math.max(Math.ceil(login.expires - now()), 1), longest);
      const keys = replaces ? [keyOf(key), keyOf(replaces)] : [keyOf(key)];
      await send(connection, holdScript, keys, [stateDigest(login.state), JSON.stringify(login), String(ttl)]);
      return true;
    },
    async consume(key, state) {
      return readLogin(await send(connection, takeScript, [keyOf(key)], [stateDigest(state)]));
    },
    async discard(key) {
      await send(connection, dropScript, [keyOf(key)], []);
    },
  };
}

function redisLimiter(connection: RedisConnection, key: string, limit: number, windowMs: number): RateLimiter {
  return {
    async allow(client) {
      const count = await send(connection, countScript, [`${key}:${client}`], [String(windowMs)]);
      if (typeof count !== 'number') throw new TransientStateUnavailable('UnexpectedReply');
      return count <= limit;
    },
  };
}

export interface RedisStateInput {
  connection: RedisConnection;
  settings: RedisSettings;
  now: () => number;
}

export function redisState({ connection, settings, now }: RedisStateInput): TransientState {
  const { prefix } = settings;
  return {
    logins: redisLogins(connection, prefix, now),
    limiter: (name, limit, windowMs) => redisLimiter(connection, `${prefix}:rate:${name}`, limit, windowMs),
    describe: () =>
      `Sign-in transactions and rate limits are kept in Redis: ${describeRedis(settings)}, prefix "${prefix}:".`,
    close: () => connection.close(),
  };
}
