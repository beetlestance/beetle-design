/* Who a review write is by (decision 022): the session's account or the token, and whether it may
   mark comments fixed, which only a token may, where its person may upload and edit, or resolve
   others' open comments, which only a signed-in Admin may. */
import { allows, roleOn } from '../../domain/access.js';
import { reviewer, type Actor } from '../../domain/review.js';
import type { Caller } from './session/index.js';

export const writerOf = ({ actor, token, machine, standing }: Caller, project: string): Actor => {
  // A service account reaches no comment or decision route; it never fixes either.
  if (machine !== undefined) return reviewer(actor);
  const role = roleOn(standing, project);
  return token
    ? { name: actor, fixes: allows(role, 'write'), settles: false }
    : reviewer(actor, role === 'admin' || role === 'owner');
};
