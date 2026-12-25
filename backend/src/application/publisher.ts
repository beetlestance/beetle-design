/* Who an upload is published for, judged again inside the publish transaction: checking and
   unpacking take minutes, and a removal, demotion, block or revocation meanwhile must stop it. */
import { allows, hasAccess, ownerStanding, roleOn, runsInstallation, standingOf } from '../domain/access.js';
import type { Standing } from '../domain/access.js';
import { machineStanding } from '../domain/machines.js';
import { localActor } from '../domain/people.js';
import type { FullState } from '../ports/access.js';

/** The credential that asked for the publication. */
export interface Publisher {
  actor: string;
  /** Set for a personal access token's request. */
  token?: string;
  /** Set for a service account's request. */
  machine?: string;
}

function personStanding(state: FullState, actor: string | null): Standing | undefined {
  if (actor === null || actor === localActor) return ownerStanding;
  const user = state.users.find((found) => found.actor === actor);
  const standing = user && standingOf(state, user);
  return standing && hasAccess(standing) ? standing : undefined;
}

function standingFor(state: FullState, { actor, token, machine }: Publisher): Standing | undefined {
  if (machine !== undefined) {
    const account = state.machines.find((found) => found.id === machine);
    const usable = account && !account.disabled && account.permissions.includes('upload');
    return usable ? machineStanding(account, state.projects) : undefined;
  }
  if (token === undefined) return personStanding(state, actor);
  // The state lists live tokens only: a revoked or expired one is not found.
  const live = state.tokens.find((found) => found.id === token);
  return live && personStanding(state, live.owner);
}

/** Whether they may still put a revision in this project; `organisation` is where a new one goes. */
export function mayPublish(
  state: FullState,
  publisher: Publisher,
  { project, organisation }: { project: string; organisation: string | null },
): boolean {
  const standing = standingFor(state, publisher);
  if (!standing) return false;
  if (runsInstallation(standing)) return true;
  if (state.projects.some((found) => found.id === project)) return allows(roleOn(standing, project), 'write');
  return organisation !== null && standing.organisations.get(organisation) === 'admin';
}
