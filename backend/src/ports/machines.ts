/** Service accounts and the unregistered machines seen (decision 022, stage 3). Accounts are
    changed through `AccessStore.change`, so each change commits with its audit row; this port is
    what a request and the lists read and record. */
import type { ProjectRef } from '../domain/access.js';
import type { SeenMachine, ServiceAccount } from '../domain/machines.js';

export interface MachineStore {
  /** The live account registered for this identity, disabled ones too. */
  find(issuer: string, subject: string): Promise<ServiceAccount | undefined>;
  /** Live accounts, newest first. */
  accounts(): Promise<ServiceAccount[]>;
  /** Names of these accounts, deleted ones too. */
  named(ids: readonly string[]): Promise<{ id: string; name: string }[]>;
  /** The issuers under which a person with this subject has signed in. */
  personIssuers(subject: string): Promise<string[]>;
  /** Every project with its organisation. */
  projects(): Promise<ProjectRef[]>;
  used(id: string, at: string): Promise<void>;
  /** Counts one refused request of an unregistered machine, then drops entries last seen before
      `keepSince` and the oldest beyond the limit, in one transaction. */
  saw(machine: Omit<SeenMachine, 'refused' | 'firstSeenAt'>, keepSince: string): Promise<void>;
  /** Unregistered machines seen since then, last first. */
  seen(since: string): Promise<SeenMachine[]>;
}
