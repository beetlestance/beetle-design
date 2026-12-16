/** Checks the push token that CI and agents send. */
export interface PushTokens {
  valid(token: string): boolean;
}

export interface ManagedPushTokens extends PushTokens {
  version(): string;
  rotate(expected: string, at: string): { token: string; version: string } | undefined;
}
