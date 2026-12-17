/* The owner's allow-list of Viewers (decision 022, stage 2): list, add and remove entries. Behind the
   session guard, owner only (route-access.ts); adding and removing need CSRF and the exact Origin.
   Removing an entry ends, in the same transaction, the Viewer sessions it no longer admits. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkViewerEntryRequest } from '@beetle-design/contracts';
import {
  entryMatches,
  maxViewerEntries,
  parseEntry,
  sameEmail,
  type EntryRefusal,
} from '../../domain/viewer-entries.js';
import type { Identity, ViewerEntry, ViewerSession, ViewerStore } from '../../ports/viewers.js';
import type { OwnerProfile } from '../sqlite/oidc-owner.js';

export interface AllowListDeps {
  access: 'local' | 'network';
  viewers: ViewerStore;
  owner: () => Promise<OwnerProfile | undefined>;
  /** BEETLE_DESIGN_OIDC_OWNER_EMAIL, which is the owner's too before the owner first signs in. */
  ownerEmail: string | undefined;
  actorOf: (request: FastifyRequest) => string;
  now: () => Date;
  newId: () => string;
}

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const error = (code: string, message: string) => ({ error: code, message });

const refusals: Record<EntryRefusal | 'owner', string> = {
  format: 'That is not an email or @domain.',
  wildcard: 'Wildcards are not allowed. Add each domain on its own, for example @eu.example.com.',
  owner: 'That is the owner’s email. The owner already has full access.',
};
const refuse = (reply: FastifyReply, reason: EntryRefusal | 'owner') =>
  reply.code(400).send({ error: 'invalid_viewer_entry', message: refusals[reason], reason });

/** One entry as the owner sees it: who signed in through it, and the browsers signed in now. */
function entryView(entry: ViewerEntry, others: ViewerEntry[], people: Identity[], live: ViewerSession[]) {
  const through = people.filter((p) => p.email !== null && entryMatches(entry, p.email));
  const sessions = live.filter((s) => s.email !== null && entryMatches(entry, s.email));
  const ending = sessions.filter((s) => !others.some((other) => entryMatches(other, s.email ?? '')));
  return {
    id: entry.id,
    kind: entry.kind,
    value: entry.value,
    createdAt: entry.createdAt,
    people: through.map((p) => ({
      name: p.name,
      email: p.email,
      signedInAt: p.signedInAt,
      sessions: sessions.filter((s) => s.account === p.actor).length,
    })),
    sessions: sessions.length,
    sessionsEnding: ending.length,
  };
}

export function allowListRoutes(app: FastifyInstance, deps: AllowListDeps): void {
  const network = deps.access === 'network';
  const at = () => deps.now().toISOString();

  app.get('/api/v1/viewers', async (_request, reply) => {
    const entries = network ? await deps.viewers.entries() : [];
    const people = network ? await deps.viewers.viewers() : [];
    const live = network ? await deps.viewers.liveSessions(at()) : [];
    return reply.send({
      access: deps.access,
      limit: maxViewerEntries,
      entries: entries.map((entry) =>
        entryView(
          entry,
          entries.filter((e) => e !== entry),
          people,
          live,
        ),
      ),
    });
  });

  app.post('/api/v1/viewers', async (request, reply) => {
    if (!network)
      return reply
        .code(409)
        .send(error('viewers_need_network', 'Viewers sign in with OpenID Connect, which needs network access.'));
    const body = checkViewerEntryRequest(request.body);
    if (!body.ok) return reply.code(400).send(error('invalid_request', 'Send { "entry": "name@example.com" }.'));
    const parsed = parseEntry(body.value.entry);
    if (!parsed.ok) return refuse(reply, parsed.reason);
    const ownerEmails = [(await deps.owner())?.email, deps.ownerEmail];
    if (parsed.kind === 'email' && ownerEmails.some((email) => sameEmail(email, parsed.value)))
      return refuse(reply, 'owner');
    const entry = { id: deps.newId(), kind: parsed.kind, value: parsed.value, createdAt: at() };
    const added = await deps.viewers.add({ ...entry, createdBy: deps.actorOf(request) }, maxViewerEntries);
    if (added === 'exists') return reply.code(409).send(error('viewer_entry_exists', 'That is already allowed.'));
    if (added === 'full')
      return reply
        .code(409)
        .send(error('viewer_entries_full', `An installation keeps at most ${maxViewerEntries} entries.`));
    return reply.code(201).send({ ...entry, people: [], sessions: 0, sessionsEnding: 0 });
  });

  app.delete<{ Params: { id: string } }>('/api/v1/viewers/:id', async (request, reply) => {
    if (!idPattern.test(request.params.id))
      return reply.code(400).send(error('invalid_request', 'Name an entry by its id.'));
    const removed = await deps.viewers.remove(request.params.id, at());
    if (!removed)
      return reply.code(404).send(error('viewer_entry_not_found', 'No such entry; it may be removed already.'));
    return reply.send(removed);
  });
}
