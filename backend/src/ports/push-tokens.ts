/** Checks the push token that the command line and CI send. */
export interface PushTokens {
  valid(token: string): boolean;
}
