/* What every TransientState promises, run against process memory and a Redis double
   (transient-state.test.ts) and against a real Redis (redis-integration.test.ts). `make` gives a
   fresh, empty state each test; time is the wall clock. */
import { randomBytes } from 'node:crypto';
import type { PendingLogin, TransientState } from '../src/ports/transient-state.js';

const random = () => randomBytes(32).toString('base64url');
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const pendingLogin = (overrides: Partial<PendingLogin> = {}): PendingLogin => ({
  state: random(),
  nonce: random(),
  verifier: random(),
  expires: Date.now() + 300_000,
  returnTo: 'https://design.example.test/sample?revision=1',
  ...overrides,
});

export function transientStateContract(make: () => Promise<TransientState> | TransientState): void {
  let state: TransientState;
  beforeEach(async () => {
    state = await make();
  });
  afterEach(async () => {
    await state.close();
  });

  describe('login transactions', () => {
    it('gives a login back once, to its own state only', async () => {
      const key = random();
      const login = pendingLogin();
      expect(await state.logins.begin(key, login)).toBe(true);
      expect(await state.logins.consume(key, 'wrong-state')).toBeUndefined();
      expect(await state.logins.consume(random(), login.state)).toBeUndefined();
      expect(await state.logins.consume(key, login.state)).toEqual(login);
      expect(await state.logins.consume(key, login.state)).toBeUndefined();
    });

    it('drops the login a browser started earlier, and one that is discarded', async () => {
      const [first, second, third] = [random(), random(), random()];
      const one = pendingLogin();
      const two = pendingLogin();
      await state.logins.begin(first, one);
      await state.logins.begin(second, two, first);
      expect(await state.logins.consume(first, one.state)).toBeUndefined();
      await state.logins.begin(third, pendingLogin());
      await state.logins.discard(second);
      expect(await state.logins.consume(second, two.state)).toBeUndefined();
    });

    it('lets exactly one of many concurrent callbacks take a login', async () => {
      const key = random();
      const login = pendingLogin();
      await state.logins.begin(key, login);
      const taken = await Promise.all(Array.from({ length: 25 }, () => state.logins.consume(key, login.state)));
      expect(taken.filter(Boolean)).toEqual([login]);
    });
  });

  describe('rate limits', () => {
    it('allows the limit per client in a window, then refuses, without affecting another client', async () => {
      const limiter = state.limiter(`test-${random().slice(0, 8)}`, 3, 60_000);
      const answers = [];
      for (let i = 0; i < 5; i++) answers.push(await limiter.allow('10.0.0.1'));
      expect(answers).toEqual([true, true, true, false, false]);
      expect(await limiter.allow('10.0.0.2')).toBe(true);
    });

    it('counts each limiter by its own name', async () => {
      const name = `test-${random().slice(0, 8)}`;
      expect(await state.limiter(name, 1, 60_000).allow('10.0.0.1')).toBe(true);
      expect(await state.limiter(`${name}-other`, 1, 60_000).allow('10.0.0.1')).toBe(true);
      expect(await state.limiter(name, 1, 60_000).allow('10.0.0.1')).toBe(false);
    });

    it('starts a new window once the first attempt is a window old', async () => {
      const limiter = state.limiter(`test-${random().slice(0, 8)}`, 1, 300);
      expect(await limiter.allow('10.0.0.1')).toBe(true);
      expect(await limiter.allow('10.0.0.1')).toBe(false);
      await pause(400);
      expect(await limiter.allow('10.0.0.1')).toBe(true);
    });

    it('allows exactly the limit of many concurrent attempts', async () => {
      const limiter = state.limiter(`test-${random().slice(0, 8)}`, 10, 60_000);
      const answers = await Promise.all(Array.from({ length: 60 }, () => limiter.allow('10.0.0.9')));
      expect(answers.filter(Boolean)).toHaveLength(10);
    });
  });
}
