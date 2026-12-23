/* Who a review write is by (decision 022): the session's account or the token, and whether it may
   mark comments fixed, which only a token may, where its person may upload and edit. */
import { allows, roleOn } from '../../domain/access.js';
import { reviewer, type Actor } from '../../domain/review.js';
import type { Caller } from './session/index.js';

export const writerOf = ({ actor, token, standing }: Caller, project: string): Actor =>
  token ? { name: actor, fixes: allows(roleOn(standing, project), 'write') } : reviewer(actor);
