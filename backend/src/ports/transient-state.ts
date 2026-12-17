/* Short-lived state that no database row needs: pending OIDC sign-ins and request rate limits.
   Process memory by default; Redis when BEETLE_DESIGN_REDIS_URL is set (docs/system/transient-state.md).
   Browser sessions are not transient: the database keeps them. */

/** One sign-in between its start and the provider's callback, kept under the browser's cookie. */
export interface PendingLogin {
  state: string;
  nonce: string;
  verifier: string;
  /** Milliseconds since the epoch; the callback refuses the login from then on. */
  expires: number;
  /** The same-site address the browser returns to. */
  returnTo: string;
}

export interface LoginTransactions {
  /** Keeps the login under the browser's key until it expires, dropping the one the browser
      started earlier. False, keeping nothing, when no more logins can be held now. */
  begin(key: string, login: PendingLogin, replaces?: string): Promise<boolean>;
  /** Removes and returns the login when its state matches, atomically, so it is used at most once.
      A wrong state leaves it in place; an unknown key returns undefined. */
  consume(key: string, state: string): Promise<PendingLogin | undefined>;
  /** Drops a login that cannot continue, such as one whose provider did not answer. */
  discard(key: string): Promise<void>;
}

/** A fixed window per client: the window starts at the client's first attempt and lasts
    `windowMs`; every attempt counts, and the first `limit` in a window are allowed. */
export interface RateLimiter {
  allow(client: string): Promise<boolean>;
}

export interface TransientState {
  logins: LoginTransactions;
  /** The limiter called `name`; each name counts separately. */
  limiter(name: string, limit: number, windowMs: number): RateLimiter;
  /** Where the state is kept, for the startup log. */
  describe(): string;
  close(): Promise<void>;
}

/** The configured store does not answer. The request fails with 503 and can be tried again;
    `reason` is an error code, never a message or an address. */
export class TransientStateUnavailable extends Error {
  constructor(readonly reason: string) {
    super(`transient state unavailable: ${reason}`);
    this.name = 'TransientStateUnavailable';
  }
}
