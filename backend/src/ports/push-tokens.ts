/** Checks the push token that CI and agents send. */
export interface PushTokens {
  valid(token: string): boolean;
}

export interface ManagedPushTokens extends PushTokens {
  version(): string;
  /** When the current token was made; undefined when there is none. */
  createdAt(): string | undefined;
  rotate(expected: string, at: string): { token: string; version: string } | undefined;
}
