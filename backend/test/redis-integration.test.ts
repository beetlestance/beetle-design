/* Transient state against a real Redis (a disposable server in CI's ci/redis job). Runs only when
   BEETLE_DESIGN_TEST_REDIS_URL is set; each run uses its own key prefix and deletes its keys. */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@redis/client';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { connectRedis } from '../src/adapters/transient/redis-client.js';
import { loginKey } from '../src/adapters/transient/state-digest.js';
import { readConfig } from '../src/bootstrap/config.js';
import { openTransientState } from '../src/bootstrap/transient-state.js';
import type { TransientState } from '../src/ports/transient-state.js';
import { network } from './network.js';
import { pendingLogin, transientStateContract } from './transient-state-contract.js';

const url = process.env.BEETLE_DESIGN_TEST_REDIS_URL;
const skipped = 'Redis integration skipped: set BEETLE_DESIGN_TEST_REDIS_URL to a disposable Redis (redis://...)';
if (!url) process.stderr.write(`${skipped}\n`);

const prefix = `bd-test:${randomBytes(6).toString('hex')}`;
const env = { BEETLE_DESIGN_REDIS_URL: url ?? '', BEETLE_DESIGN_REDIS_PREFIX: prefix };
const open = () => openTransientState(readConfig(env));

/** A plain client for looking at and deleting this run's keys. */
const plain = () => createClient({ url: url as string });
async function inspect<T>(use: (redis: ReturnType<typeof plain>) => Promise<T>): Promise<T> {
  const redis = plain();
  redis.on('error', () => undefined);
  await redis.connect();
  try {
    return await use(redis);
  } finally {
    await redis.close();
  }
}

describe.skipIf(!url)(url ? 'transient state against Redis' : skipped, () => {
  afterAll(async () => {
    await inspect(async (redis) => {
      const keys = await redis.keys(`${prefix}:*`);
      if (keys.length) await redis.del(keys);
    });
  });

  describe('contract', () => {
    transientStateContract(open);
  });

  it('stores a login with its expiry and lets it lapse', async () => {
    const state = await open();
    const login = pendingLogin({ expires: Date.now() + 300 });
    await state.logins.begin('lapsing', login);
    const ttl = await inspect((redis) => redis.pTTL(`${prefix}:login:${loginKey('lapsing')}`));
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(300);
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(await state.logins.consume('lapsing', login.state)).toBeUndefined();
    await state.close();
  });

  it('shares logins and counters between two connections, as two processes would', async () => {
    const one: TransientState = await open();
    const two: TransientState = await open();
    const login = pendingLogin();
    await one.logins.begin('shared', login);
    const taken = await Promise.all([
      one.logins.consume('shared', login.state),
      two.logins.consume('shared', login.state),
    ]);
    expect(taken.filter(Boolean)).toHaveLength(1);
    const name = `shared-${randomBytes(4).toString('hex')}`;
    const answers = await Promise.all(
      Array.from({ length: 20 }, (_, i) => (i % 2 ? one : two).limiter(name, 7, 60_000).allow('10.0.0.1')),
    );
    expect(answers.filter(Boolean)).toHaveLength(7);
    await Promise.all([one.close(), two.close()]);
  });

  it('refuses a wrong password at once, naming the setting and never the password', async () => {
    const wrong = new URL(url as string);
    wrong.username = 'nobody';
    wrong.password = 'not-the-password';
    const failure = connectRedis({ url: wrong, prefix }, { wait: async () => undefined });
    await expect(failure).rejects.toThrow(/^Redis \(BEETLE_DESIGN_REDIS_URL\): .* (WRONGPASS|NOAUTH) after 1 attempt$/);
    await failure.catch((error: Error) => expect(error.message).not.toContain('not-the-password'));
  });

  it('signs in through the routes with the login and rate limit in Redis', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'beetle-design-redis-'));
    const db = openDatabase(join(dir, 'design.sqlite'));
    migrate(db);
    const state = await open();
    try {
      const runtime = { now: () => new Date(), newId: () => randomBytes(8).toString('hex'), report: () => undefined };
      const { app, signIn } = network(db, dir, runtime, state);
      const logins = () => inspect((redis) => redis.keys(`${prefix}:login:*`));
      const before = await logins();
      const headers = await signIn();
      expect((await app.inject({ url: '/api/v1/projects', headers })).statusCode).toBe(200);
      expect(await logins()).toEqual(before);
      expect(await inspect((redis) => redis.exists(`${prefix}:rate:session-start:127.0.0.1`))).toBe(1);
    } finally {
      await state.close();
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
