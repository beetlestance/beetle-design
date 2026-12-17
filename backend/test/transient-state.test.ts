/* Transient state: the shared contract in memory and against a Redis double, the Redis settings,
   startup diagnostics, and what browsers get while configured Redis is not answering. */
import { memoryState } from '../src/adapters/transient/memory-state.js';
import { connectRedis, describeRedis, redisErrorCode } from '../src/adapters/transient/redis-client.js';
import { redisState, takeScript } from '../src/adapters/transient/redis-state.js';
import { readConfig } from '../src/bootstrap/config.js';
import { openTransientState } from '../src/bootstrap/transient-state.js';
import { TransientStateUnavailable } from '../src/ports/transient-state.js';
import { pendingLogin, transientStateContract } from './transient-state-contract.js';
import { redisDouble } from './redis-double.js';

const settings = { url: new URL('redis://127.0.0.1:6379'), prefix: 'bd-test' };
const network = { BEETLE_DESIGN_ORIGIN: 'http://127.0.0.1:4570' };

describe('process memory transient state', () => {
  transientStateContract(() => memoryState(Date.now));
});

describe('Redis transient state against a double', () => {
  transientStateContract(() => redisState({ connection: redisDouble(), settings, now: Date.now }));

  it('keeps logins under the cookie digest with their expiry, and counters with the window', async () => {
    const double = redisDouble();
    const state = redisState({ connection: double, settings, now: Date.now });
    await state.logins.begin('cookie-value', pendingLogin({ expires: Date.now() + 300_000 }));
    await state.limiter('session-start', 10, 60_000).allow('10.0.0.1');
    const [login, rate] = double.keys();
    expect(login).toMatch(/^bd-test:login:[0-9a-f]{64}$/);
    expect(login).not.toContain('cookie-value');
    expect(rate).toBe('bd-test:rate:session-start:10.0.0.1');
    expect(double.ttl(login as string)).toBeGreaterThan(299_000);
    expect(double.ttl(rate as string)).toBeGreaterThan(59_000);
  });

  it('refuses a stored login that is not one, and fails with 503 material when Redis is down', async () => {
    const corrupt = redisDouble();
    corrupt.eval = async (script) => (script === takeScript ? '{"state":1}' : 1);
    const state = redisState({ connection: corrupt, settings, now: Date.now });
    expect(await state.logins.consume('key', 'state')).toBeUndefined();
    const down = redisDouble();
    down.down = true;
    const offline = redisState({ connection: down, settings, now: Date.now });
    await expect(offline.limiter('x', 1, 1000).allow('a')).rejects.toBeInstanceOf(TransientStateUnavailable);
    await expect(offline.logins.consume('k', 's')).rejects.toThrow(/ClientOfflineError/);
  });
});

describe('Redis settings', () => {
  it('keeps state in memory when no URL is set, empty values included', async () => {
    const config = readConfig({ BEETLE_DESIGN_REDIS_URL: ' ', BEETLE_DESIGN_REDIS_PREFIX: '' });
    expect(config.redis).toBeUndefined();
    expect((await openTransientState(config)).describe()).toBe(
      'Sign-in transactions and rate limits are kept in process memory.',
    );
  });

  it('reads a TLS URL and an explicit prefix, and derives a per-origin prefix by default', () => {
    const tls = readConfig({
      BEETLE_DESIGN_REDIS_URL: 'rediss://design:s3cret@cache.example.test:6380/2',
      BEETLE_DESIGN_REDIS_PREFIX: 'teams:design',
    }).redis;
    expect(tls?.prefix).toBe('teams:design');
    expect(describeRedis(tls!)).toBe('rediss://cache.example.test:6380/2');
    const one = readConfig({ ...network, BEETLE_DESIGN_REDIS_URL: 'redis://cache' }).redis?.prefix;
    const two = readConfig({ BEETLE_DESIGN_ORIGIN: 'http://127.0.0.1:4580', BEETLE_DESIGN_REDIS_URL: 'redis://cache' });
    expect(one).toMatch(/^beetle-design:[0-9a-f]{12}$/);
    expect(two.redis?.prefix).not.toBe(one);
  });

  it.each([
    [{ BEETLE_DESIGN_REDIS_PREFIX: 'design' }, /BEETLE_DESIGN_REDIS_URL is required/],
    [{ BEETLE_DESIGN_REDIS_URL: 'http://user:s3cret@cache:6379' }, /BEETLE_DESIGN_REDIS_URL must be/],
    [{ BEETLE_DESIGN_REDIS_URL: 'redis://:s3cret@cache/0?tls=1' }, /BEETLE_DESIGN_REDIS_URL must be/],
    [{ BEETLE_DESIGN_REDIS_URL: 'redis://:s3cret@cache/db' }, /BEETLE_DESIGN_REDIS_URL must be/],
    [{ BEETLE_DESIGN_REDIS_URL: 's3cret' }, /BEETLE_DESIGN_REDIS_URL must be/],
    [{ BEETLE_DESIGN_REDIS_URL: 'redis://cache', BEETLE_DESIGN_REDIS_PREFIX: 'a:' }, /PREFIX must be/],
    [{ BEETLE_DESIGN_REDIS_URL: 'redis://cache', BEETLE_DESIGN_REDIS_PREFIX: 'a b' }, /PREFIX must be/],
  ])('refuses %o, naming the setting and never the password', (env, message) => {
    expect(() => readConfig(env)).toThrow(message);
    try {
      readConfig(env);
    } catch (error) {
      expect((error as Error).message).not.toContain('s3cret');
    }
  });
});

describe('Redis startup check', () => {
  it('names the setting, host and error code after a bounded retry, never the password', async () => {
    const waits: number[] = [];
    const url = new URL('redis://design:s3cret@127.0.0.1:1/3');
    const failure = connectRedis({ url, prefix: 'p' }, { wait: async (ms) => void waits.push(ms) });
    await expect(failure).rejects.toThrow(
      'Redis (BEETLE_DESIGN_REDIS_URL): redis://127.0.0.1:1/3 cannot be reached, ECONNREFUSED after 2 attempts',
    );
    await failure.catch((error: Error) => expect(error.message).not.toMatch(/s3cret|design@/));
    expect(waits).toEqual([2_000]);
  });

  it('reads codes, never messages', () => {
    expect(
      redisErrorCode(Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:6379'), { code: 'ECONNREFUSED' })),
    ).toBe('ECONNREFUSED');
    expect(redisErrorCode(new Error('WRONGPASS invalid username-password pair or user is disabled.'))).toBe(
      'WRONGPASS',
    );
    class ConnectionTimeoutError extends Error {}
    expect(redisErrorCode(new ConnectionTimeoutError('Connection timeout'))).toBe('ConnectionTimeoutError');
    expect(redisErrorCode(new Error('redis://user:s3cret@host failed'))).toBe('UnknownError');
    expect(redisErrorCode('text')).toBe('UnknownError');
  });
});
