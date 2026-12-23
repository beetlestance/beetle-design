/* What a service account's permissions store as, in either database: one comma-separated column. */
import { machinePermissions, type MachinePermission } from '../domain/machines.js';

export const joinMachinePermissions = (permissions: readonly MachinePermission[]): string => permissions.join(',');

export const splitMachinePermissions = (stored: string): MachinePermission[] =>
  machinePermissions.filter((permission) => stored.split(',').includes(permission));
