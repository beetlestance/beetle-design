/* Removing a person from the installation: only someone with no access, which the blocked are too.
   Their row is kept, marked removed, so comments and decisions keep their name; the access state
   leaves them out, and their next sign-in adds them again with no access. */
import { hasAccess, runsInstallation, standingOf, type AccessState, type User } from '../domain/access.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change } from '../ports/access.js';
import { auditOf, labelOf, revocation, type AccessDeps, type Editor } from './access-deps.js';
import { done, forbidden, noMember, refused, signOutWrites } from './member-changes.js';
import { editorNow } from './tokens.js';

/** Why the editor may not remove this person. */
function removalRefusal(state: AccessState, editor: Editor, target: User) {
  if (target.role === 'owner') return fail(403, 'owner_only', 'The Owner cannot be removed.');
  if (target.actor === editor.actor) return fail(409, 'own_account', 'You cannot remove yourself.');
  const standing = standingOf(state, target);
  if (standing && hasAccess(standing))
    return fail(409, 'has_access', 'They hold a role. Take away their roles or block them first.');
  return undefined;
}

function removalPlan(deps: AccessDeps, state: AccessState, editor: Editor, id: string): Change<Outcome<null>> {
  if (!runsInstallation(editor.standing)) return refused(forbidden());
  const target = state.users.find((user) => user.actor === id);
  if (!target) return refused(noMember());
  const no = removalRefusal(state, editor, target);
  if (no) return refused(no);
  const label = labelOf(target);
  const event = auditOf(deps, editor, { action: 'person_removed', target: label, detail: label });
  return done(null, [
    { removeUser: target.actor },
    { dropGrantsOf: target.actor },
    { audit: event },
    ...signOutWrites(deps, { state, editor, target }),
    ...revocation(deps, { state, editor, owners: [target.actor], label }),
  ]);
}

export const removeMember = (deps: AccessDeps, asked: Editor, id: string) =>
  deps.access.change<Outcome<null>>(deps.now().toISOString(), (state) =>
    removalPlan(deps, state, editorNow(state, asked), id),
  );
