/** Time, identifiers and the error log, injected so use cases stay deterministic in tests. */
export interface Runtime {
  now(): Date;
  newId(): string;
  /** Records a failure that is not the client's fault, for the operator. */
  report(context: string, error: unknown): void;
}
