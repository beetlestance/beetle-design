/** Time and identifiers, injected so use cases stay deterministic in tests. */
export interface Runtime {
  now(): Date;
  newId(): string;
}
