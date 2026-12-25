/* Registering, changing and deleting service accounts (decision 022, stage 3), and listing them and
   the unregistered machines seen. The installation's Admins only (route-access.ts). Each change is
   planned from the state and applied with its audit row in one transaction. */
import { runsInstallation, type AccessState } from '../domain/access.js';
import type { AuditAction } from '../domain/audit.js';
import {
  machineLimits,
  orderedPermissions,
  providerValue,
  sameIssuer,
  type MachinePermission,
  type ServiceAccount,
} from '../domain/machines.js';
import { permissionWords, tokenLimits, tokenName } from '../domain/tokens.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change, FullState, Write } from '../ports/access.js';
import type { MachineStore } from '../ports/machines.js';
import { auditOf, type AccessDeps, type Editor } from './access-deps.js';
import { forbidden } from './member-changes.js';
import { editorNow } from './tokens.js';

export interface MachineAdminDeps extends Pick<AccessDeps, 'access' | 'now' | 'newId'> {
  machines: MachineStore;
  /** The configured issuer, when service accounts are on. */
  issuer: string | undefined;
}

export interface MachineRequest {
  issuer?: string;
  subject: string;
  clientId?: string;
  name: string;
  permissions?: readonly MachinePermission[];
  /** Null or left out: every organisation. */
  organisations?: readonly string[] | null;
}

export interface MachinePatch {
  name?: string;
  permissions?: readonly MachinePermission[];
  organisations?: readonly string[] | null;
  clientId?: string | null;
  disabled?: boolean;
}

/** An account as listed. */
export function machineView({ deletedAt, ...account }: ServiceAccount) {
  void deletedAt;
  return account;
}

export const listMachines = async (deps: Pick<MachineAdminDeps, 'machines'>) =>
  (await deps.machines.accounts()).map(machineView);

/** Unregistered machines seen under the configured issuer. */
export async function listSeen(deps: MachineAdminDeps) {
  if (deps.issuer === undefined) return [];
  const since = new Date(deps.now().getTime() - machineLimits.seenDays * 24 * 3_600_000).toISOString();
  const [seen, accounts] = await Promise.all([deps.machines.seen(since), deps.machines.accounts()]);
  const issuer = deps.issuer;
  const registered = new Set(accounts.filter((a) => sameIssuer(a.issuer, issuer)).map((a) => a.subject));
  return seen.filter((machine) => sameIssuer(machine.issuer, issuer) && !registered.has(machine.subject));
}

const invalid = (message: string) => fail(400, 'invalid_request', message);
const off = () =>
  fail(
    409,
    'service_accounts_off',
    'Service accounts are off: they need network access and BEETLE_DESIGN_OIDC_API_AUDIENCE.',
  );
const missing = () => fail(404, 'service_account_not_found', 'No such service account; it may be deleted already.');
const refused = <T>(result: Outcome<T>): Change<Outcome<T>> => ({ writes: [], result });
const nameProblem = () => invalid(`Name the account in 1 to ${tokenLimits.name} visible characters, not a secret.`);
const clientProblem = () =>
  invalid(`A client ID is 1 to ${machineLimits.clientId} characters, as the provider has it.`);

const powers = (permissions: readonly MachinePermission[]) =>
  permissions.map((permission) => permissionWords[permission]).join(', ');

interface Changed {
  deps: MachineAdminDeps;
  editor: Editor;
}

function written(
  { deps, editor }: Changed,
  account: ServiceAccount,
  action: AuditAction,
  detail: string,
): Change<Outcome<ServiceAccount>> {
  const event = auditOf(deps, editor, { action, target: account.name, detail: `${account.name}: ${detail}` });
  const writes: Write[] = [{ putMachine: account }, { audit: event }];
  return { writes, result: { ok: true, value: account } };
}

/** Whether the editor still runs the installation, asked inside the change. */
const runs = (state: AccessState, editor: Editor) => runsInstallation(editorNow(state, editor).standing);

const unknownOrganisation = (state: AccessState, account: ServiceAccount) =>
  account.organisations?.some((id) => !state.organisations.some((o) => o.id === id))
    ? fail(404, 'organisation_not_found', 'No such organisation.')
    : undefined;

/** The names an account is limited to, as its audit row says them. */
const reach = (state: AccessState, { organisations }: ServiceAccount) =>
  organisations === null
    ? 'every organisation'
    : organisations.map((id) => state.organisations.find((o) => o.id === id)?.name ?? id).join(', ') ||
      'no organisation';

/** The account to add, or why the request is refused before anything is read. */
function newAccount(deps: MachineAdminDeps, request: MachineRequest): Outcome<ServiceAccount> {
  if (deps.issuer === undefined) return off();
  if (request.issuer !== undefined && !sameIssuer(request.issuer, deps.issuer))
    return invalid('Machines can only come from the configured sign-in provider.');
  const name = tokenName(request.name);
  if (!name) return nameProblem();
  const subject = providerValue(request.subject, machineLimits.subject);
  if (!subject) return invalid(`A subject is 1 to ${machineLimits.subject} characters, as the provider has it.`);
  const clientId = request.clientId === undefined ? null : providerValue(request.clientId, machineLimits.clientId);
  if (clientId === undefined) return clientProblem();
  const account: ServiceAccount = {
    id: deps.newId(),
    issuer: deps.issuer,
    subject,
    clientId,
    name,
    permissions: orderedPermissions(request.permissions ?? []),
    organisations: request.organisations ? [...request.organisations] : null,
    disabled: false,
    createdAt: deps.now().toISOString(),
    lastUsedAt: null,
    deletedAt: null,
  };
  return { ok: true, value: account };
}

function createPlan(changed: Changed, state: FullState, account: ServiceAccount): Change<Outcome<ServiceAccount>> {
  if (!runs(state, changed.editor)) return refused(forbidden());
  const { issuer, subject } = account;
  if (state.machines.some((found) => found.subject === subject && sameIssuer(found.issuer, issuer)))
    return refused(fail(409, 'service_account_exists', 'That machine is registered already.'));
  if (state.users.some((user) => user.subject === subject && sameIssuer(user.issuer, issuer)))
    return refused(invalid('That subject is a person who signs in; a service account is a machine.'));
  if (state.machines.length >= machineLimits.accounts)
    return refused(
      fail(409, 'service_account_limit', `There are ${machineLimits.accounts} service accounts; delete one first.`),
    );
  const unknown = unknownOrganisation(state, account);
  if (unknown) return refused(unknown);
  const detail = `${powers(account.permissions)} · ${reach(state, account)}`;
  const plan = written(changed, account, 'service_account_created', detail);
  plan.writes.push({ forgetSeen: { issuer, subject } });
  return plan;
}

export async function createMachine(deps: MachineAdminDeps, editor: Editor, request: MachineRequest) {
  const account = newAccount(deps, request);
  if (!account.ok) return account;
  const outcome = await deps.access.change(account.value.createdAt, (state) =>
    createPlan({ deps, editor }, state, account.value),
  );
  return outcome.ok ? { ok: true as const, value: machineView(outcome.value) } : outcome;
}

const patchedOrganisations = ({ organisations }: ServiceAccount, patch: MachinePatch) => {
  if (patch.organisations === undefined) return organisations;
  return patch.organisations === null ? null : [...patch.organisations];
};

/** The account with the patch applied, or why the patch is refused. */
function patched(account: ServiceAccount, patch: MachinePatch): Outcome<ServiceAccount> {
  const name = patch.name === undefined ? account.name : tokenName(patch.name);
  if (!name) return nameProblem();
  const clientId =
    patch.clientId === undefined || patch.clientId === null
      ? patch.clientId
      : providerValue(patch.clientId, machineLimits.clientId);
  if (patch.clientId !== undefined && clientId === undefined) return clientProblem();
  return {
    ok: true,
    value: {
      ...account,
      name,
      clientId: clientId === undefined ? account.clientId : clientId,
      permissions: patch.permissions === undefined ? account.permissions : orderedPermissions(patch.permissions),
      organisations: patchedOrganisations(account, patch),
      disabled: patch.disabled ?? account.disabled,
    },
  };
}

/** What a change did, in words; empty when it changed nothing. */
function difference(state: AccessState, before: ServiceAccount, after: ServiceAccount): string {
  const reached = reach(state, after);
  const parts = [
    reached !== reach(state, before) && `reaches ${reached}`,
    after.name !== before.name && `renamed from ${before.name}`,
    after.permissions.join() !== before.permissions.join() && powers(after.permissions),
    after.clientId !== before.clientId && (after.clientId === null ? 'client ID cleared' : 'client ID changed'),
    after.disabled !== before.disabled && (after.disabled ? 'disabled' : 'enabled'),
  ];
  return parts.filter(Boolean).join(' · ');
}

export async function changeMachine(deps: MachineAdminDeps, editor: Editor, id: string, patch: MachinePatch) {
  const outcome = await deps.access.change<Outcome<ServiceAccount>>(deps.now().toISOString(), (state) => {
    if (!runs(state, editor)) return refused(forbidden());
    const account = state.machines.find((found) => found.id === id);
    if (!account) return refused(missing());
    const next = patched(account, patch);
    if (!next.ok) return refused(next);
    const unknown = patch.organisations === undefined ? undefined : unknownOrganisation(state, next.value);
    if (unknown) return refused(unknown);
    const detail = difference(state, account, next.value);
    if (!detail) return { writes: [], result: next };
    const disabling = next.value.disabled && !account.disabled;
    const action = disabling ? 'service_account_disabled' : 'service_account_changed';
    return written({ deps, editor }, next.value, action, detail);
  });
  return outcome.ok ? { ok: true as const, value: machineView(outcome.value) } : outcome;
}

export async function deleteMachine(deps: MachineAdminDeps, editor: Editor, id: string) {
  const at = deps.now().toISOString();
  return deps.access.change<Outcome<ServiceAccount>>(at, (state) => {
    if (!runs(state, editor)) return refused(forbidden());
    const account = state.machines.find((found) => found.id === id);
    if (!account) return refused(missing());
    return written({ deps, editor }, { ...account, deletedAt: at }, 'service_account_deleted', 'deleted');
  });
}
