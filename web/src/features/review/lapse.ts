/* An approval that the screenshots of this revision have ended (review.json's `lapsed`), in words,
   with those designs use: changed, comparing, approve again. */
import type { ReviewFile } from '@beetle-design/contracts';
import { personOf, type People } from '../../app/people.js';
import { when } from '../home/when.js';
import { shotLabel } from './CommentItem.js';
import type { ReviewModel } from './model.js';
import { statusOf, type ReviewCase } from './reviewState.js';

export type Lapse = NonNullable<ReviewFile['lapsed']>[string];

export function lapseOf(file: ReviewFile | undefined, caseId: string): Lapse | undefined {
  return file?.lapsed && Object.hasOwn(file.lapsed, caseId) ? file.lapsed[caseId] : undefined;
}

/** Where the case stands, and what ended its approval. */
export const standingAt = (file: ReviewFile | undefined, caseId = '') => ({
  status: statusOf(file, caseId),
  lapse: lapseOf(file, caseId),
});

/** Shots named in one sentence; the rest are counted. */
const named = 4;

function namesOf(model: ReviewModel, shots: readonly string[]): string {
  const names = shots.slice(0, named).map((id) => {
    const shot = model.shotById(id);
    return shot ? shotLabel(model, shot) || id : `${id} (removed)`;
  });
  const more = shots.length - names.length;
  return more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ');
}

/** What changed, and who approved and when before it. */
export function lapseSaid(
  model: ReviewModel,
  { lapse, entry, people }: { lapse: Lapse | undefined; entry: ReviewCase; people?: People | undefined },
): { what?: string; before?: string } {
  if (!lapse) return {};
  const { decidedBy, decidedAt } = entry;
  const by = decidedBy && personOf(people, decidedBy).name;
  const approval = [`Approved by ${by ?? 'someone'}`, decidedAt && when.format(new Date(decidedAt))]
    .filter(Boolean)
    .join(', ');
  if (lapse.reason === 'comparing') return { before: `${approval}, comparing with this version` };
  const names = namesOf(model, lapse.shots);
  const what = lapse.reason === 'changed' ? `Changed: ${names}` : `Approve again, could not compare: ${names}`;
  return { what, before: `${approval}, before this change` };
}
