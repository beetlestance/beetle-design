/** Checks the push token that the command line and CI send. */
export interface PushTokens {
  valid(token: string): boolean;
}

export interface ManagedPushTokens extends PushTokens {
  version(): string;
  rotate(expected: string, at: string): { token: string; version: string } | undefined;
}
