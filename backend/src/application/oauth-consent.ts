/* The consent screen's reads and answers. A person approves only what their role gives; the
   answer is planned from the state and applied in one transaction, so a request is answered
   once. */
import type { Standing } from '../domain/access.js';
import { oauthLimits, redirectTo, type Authorization } from '../domain/oauth.js';
import {
  bestRole,
  grantable,
  permissionWords,
  tokenLimits,
  tokenPermissions,
  type TokenPermission,
} from '../domain/tokens.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change } from '../ports/access.js';
import { auditOf, type AccessDeps, type Editor } from './access-deps.js';
import type { ClientDeps } from './oauth-clients.js';
import { ownerKey, standingNow } from './tokens.js';

export interface ConsentDeps extends Pick<AccessDeps, 'access' | 'projects' | 'now' | 'newId'>, ClientDeps {
  /** The issuer, sent back as `iss`: the MCP origin. */
  issuer: string;
}

const gone = () =>
  fail(404, 'request_not_found', 'This sign-in request expired or was already answered. Start again from the app.');

const pending = (found: Authorization | undefined, now: string): found is Authorization =>
  found !== undefined && found.codeHash === null && found.expiresAt > now;

async function visibleProjects(deps: ConsentDeps, standing: Standing): Promise<number> {
  const projects = await deps.projects();
  if (standing.installation || standing.every) return projects.length;
  return projects.filter(({ id }) => standing.projects.has(id)).length;
}

/** What the consent screen shows about a pending request. */
export async function describeRequest(deps: ConsentDeps, editor: Editor, id: string) {
  const found = await deps.oauth.request(id);
  if (!pending(found, deps.now().toISOString())) return gone();
  const client = await deps.oauth.client(found.clientId);
  if (!client) return gone();
  return {
    ok: true as const,
    value: {
      client: { name: client.name, registeredAt: client.createdAt },
      redirectUri: found.redirectUri,
      role: bestRole(editor.standing) ?? 'viewer',
      permissions: grantable(editor.standing),
      projects: await visibleProjects(deps, editor.standing),
      days: oauthLimits.tokenDays,
    },
  };
}

export interface Answer {
  id: string;
  client: string;
  /** A new one-time code and its hash, used only on approval. */
  code: string;
  codeHash: string;
}

type Redirect = Outcome<{ redirect: string }>;

const refused = (result: Redirect): Change<Redirect> => ({ writes: [], result });

interface Approval {
  editor: Editor;
  answer: Answer;
  wanted: readonly TokenPermission[];
  standing: Standing;
}

function approval(deps: ConsentDeps, found: Authorization, { editor, answer, wanted, standing }: Approval) {
  const allowed = grantable(standing);
  const over = wanted.find((permission) => !allowed.includes(permission));
  if (over)
    return refused(fail(403, 'forbidden_role', `Your role cannot give the ${permissionWords[over]} permission.`));
  const permissions = tokenPermissions.filter((p) => p === 'read' || wanted.includes(p));
  const approved: Authorization = {
    ...found,
    codeHash: answer.codeHash,
    actor: editor.actor,
    owner: ownerKey(editor),
    permissions,
    expiresAt: new Date(deps.now().getTime() + oauthLimits.codeMs).toISOString(),
  };
  const powers = permissions.map((p) => permissionWords[p]).join(', ');
  const audit = auditOf(deps, editor, {
    kind: 'token',
    action: 'consent_given',
    target: answer.client,
    detail: `${answer.client}: ${powers}`,
  });
  const redirect = redirectTo(found.redirectUri, deps.issuer, { code: answer.code, state: found.state });
  const result: Redirect = { ok: true, value: { redirect } };
  return { writes: [{ putAuthorization: approved }, { audit }], result };
}

export function approveRequest(
  deps: ConsentDeps,
  editor: Editor,
  answer: Answer,
  wanted: readonly TokenPermission[],
): Promise<Redirect> {
  const now = deps.now().toISOString();
  return deps.access.authorization<Redirect>(now, { id: answer.id }, (state, found) => {
    if (!pending(found, now)) return refused(gone());
    const standing = standingNow(state, editor);
    if (!standing) return refused(fail(403, 'forbidden_role', 'Your role cannot do that here.'));
    if (state.tokens.filter((token) => token.owner === ownerKey(editor)).length >= tokenLimits.perPerson)
      return refused(fail(409, 'token_limit', `You have ${tokenLimits.perPerson} tokens; revoke one first.`));
    return approval(deps, found, { editor, answer, wanted, standing });
  });
}

export function denyRequest(deps: ConsentDeps, editor: Editor, answer: Pick<Answer, 'id' | 'client'>) {
  const now = deps.now().toISOString();
  return deps.access.authorization<Redirect>(now, { id: answer.id }, (_state, found) => {
    if (!pending(found, now)) return refused(gone());
    const event = auditOf(deps, editor, {
      kind: 'token',
      action: 'consent_refused',
      target: answer.client,
      detail: `${answer.client}: refused`,
    });
    const audit = { ...event, outcome: 'refused' as const, repeatKey: `consent|${editor.actor}|${answer.client}` };
    const redirect = redirectTo(found.redirectUri, deps.issuer, { error: 'access_denied', state: found.state });
    return {
      writes: [{ dropAuthorization: found.id }, { audit }],
      result: { ok: true, value: { redirect } },
    };
  });
}
