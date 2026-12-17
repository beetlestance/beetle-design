/** Checks the push token that CI and agents send. */
export interface PushTokens {
  valid(token: string): Promise<boolean>;
}

export interface ManagedPushTokens extends PushTokens {
  version(): Promise<string>;
  /** When the current token was made; undefined when there is none. */
  createdAt(): Promise<string | undefined>;
  /** In one transaction: replaces the token with a new one if the current version is still
      `expected`; undefined, changing nothing, when it is not. */
  rotate(expected: string, at: string): Promise<{ token: string; version: string } | undefined>;
}
