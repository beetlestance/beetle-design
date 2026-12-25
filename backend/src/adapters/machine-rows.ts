/* What a service account's permissions store as, in either database: one comma-separated column. */
import { machinePermissions, type MachinePermission } from '../domain/machines.js';

export const joinMachinePermissions = (permissions: readonly MachinePermission[]): string => permissions.join(',');

export const splitMachinePermissions = (stored: string): MachinePermission[] =>
  machinePermissions.filter((permission) => stored.split(',').includes(permission));

/** The organisations an account is limited to: null is every one, an empty text none. */
export const joinOrganisations = (organisations: readonly string[] | null): string | null =>
  organisations && organisations.join(',');

export const splitOrganisations = (stored: string | null): string[] | null =>
  stored === null ? null : stored.split(',').filter(Boolean);
