/* The Service accounts tab's reads, writes and wording (decision 022, stage 3). */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkSeenMachinesResponse,
  checkServiceAccountResponse,
  checkServiceAccountsResponse,
  type SeenMachinesResponse,
  type ServiceAccountsResponse,
} from '@beetle-design/contracts';
import { csrfToken, deletePath, getJson, write } from '../../app/api.js';

export type Accounts = ServiceAccountsResponse;
export type Account = ServiceAccountsResponse['accounts'][number];
export type Seen = SeenMachinesResponse['machines'][number];
export type MachinePermission = Account['permissions'][number];

export const machinePermissions: { value: MachinePermission; name: string; help: string }[] = [
  { value: 'read', name: 'Read', help: 'Projects, screenshots, designs and review comments' },
  { value: 'upload', name: 'Upload', help: 'Upload and import bundles into projects that exist' },
  { value: 'edit_designs', name: 'Edit designs', help: 'Change design files and take screen locks' },
];

export const permissionName = (value: MachinePermission) =>
  machinePermissions.find((permission) => permission.value === value)?.name ?? value;

export const useAccounts = () =>
  useQuery({
    queryKey: ['service-accounts'],
    queryFn: () => getJson('/service-accounts', checkServiceAccountsResponse),
  });

export const useSeen = () =>
  useQuery({
    queryKey: ['service-accounts', 'seen'],
    queryFn: () => getJson('/service-accounts/seen', checkSeenMachinesResponse),
  });

/** Reads the accounts, the seen machines and the audit list again after a change. */
export function useMachinesChanged() {
  const client = useQueryClient();
  return () => Promise.all(['service-accounts', 'audit'].map((key) => client.invalidateQueries({ queryKey: [key] })));
}

export interface MachineFields {
  name: string;
  clientId: string;
  subject: string;
  permissions: MachinePermission[];
  /** Null: every organisation. Left out: as it is, or every one for a new account. */
  organisations?: string[] | null;
}

async function send(method: 'POST' | 'PATCH', path: string, value: unknown) {
  const init = {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
    csrf: await csrfToken(),
  };
  return write(path, init, checkServiceAccountResponse);
}

const pathOf = (account: Account) => `/service-accounts/${encodeURIComponent(account.id)}`;

export const register = ({ clientId, ...fields }: MachineFields) =>
  send('POST', '/service-accounts', { ...fields, ...(clientId ? { clientId } : {}) });

export const save = (account: Account, { name, clientId, permissions, organisations }: MachineFields) =>
  send('PATCH', pathOf(account), {
    name,
    permissions,
    ...(organisations === undefined ? {} : { organisations }),
    clientId: clientId || null,
  });

export const setDisabled = (account: Account, disabled: boolean) => send('PATCH', pathOf(account), { disabled });

export const remove = (account: Account) => deletePath(pathOf(account));
