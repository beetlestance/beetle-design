/* Approving a design's screen, or one of its states, and withdrawing that. Without a state both mean
   the whole screen, every state. */
import type { DesignDecision, DesignDecisionRequest } from '@beetle-design/contracts';
import { statesOf } from '../domain/design-review.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { missing, refused, unknownVersion, versionFiles, type DesignReviewDeps } from './design-review.js';
import { movedFrom } from './moved-approvals.js';
import { screenStatesOf, stateDecisions } from './state-decisions.js';

/** Why the version's screen takes no decision: it lacks the screen, or the state. */
export function stateLacking(files: ReadonlyMap<string, string>, screen: string, state: string | undefined) {
  const states = statesOf(files, screen);
  const problem = (message: string) => ({ path: 'states.json', message });
  if (!states) return problem(`has no screen ${screen}`);
  if (state !== undefined && !states.includes(state)) return problem(`screen ${screen} has no state ${state}`);
  return undefined;
}

export async function decideDesignScreen(
  deps: DesignReviewDeps,
  project: string,
  screen: string,
  actor: Actor,
  request: DesignDecisionRequest,
): Promise<Outcome<DesignDecision>> {
  if (!(await deps.designs.design(project))) return missing();
  const version = await deps.designs.version(project, request.version);
  const files = version && (await versionFiles(deps, { project }, request.version));
  if (!files) return refused('decision_refused', [unknownVersion(request.version, { project })]);
  if (version.name === null) return fail(409, 'not_named', 'Decisions are for named versions.');
  const problem = stateLacking(files, screen, request.state);
  if (problem) return refused('decision_refused', [problem]);
  const decision: DesignDecision = {
    screen,
    ...request,
    decidedAt: deps.runtime.now().toISOString(),
    decidedBy: actor.name,
  };
  if ((await deps.designReviews.decide(project, decision)) === 'missing') return missing();
  return { ok: true, value: decision };
}

/** Withdraws one state's approval. A whole screen's becomes one for each other state it covered. */
async function clearState(deps: DesignReviewDeps, project: string, screen: string, state: string) {
  const { decisions } = await deps.designReviews.read(project);
  const whole = decisions.find((d) => d.screen === screen && d.state === undefined);
  const version = whole && (await deps.designs.version(project, whole.version));
  const others = ((await screenStatesOf(deps, version)).get(screen) ?? []).filter((id) => id !== state);
  return deps.designReviews.clearState(project, { screen, state }, (now) =>
    now.version === whole?.version ? others.map((id) => ({ ...now, state: id })) : undefined,
  );
}

/** An approval that came along with a state that moved is stored at the place it came from, so that
    is withdrawn too. Read before anything is removed, which would change what is found. */
async function movedSources(deps: DesignReviewDeps, project: string, screen: string, state: string | undefined) {
  const head = await deps.designs.version(project, 'head');
  if (!head) return [];
  // The head may be a checkpoint nothing was compared with yet; the approval is seen at a named version.
  const last = (await deps.designs.named(project)).sort((a, b) => b.seq - a.seq)[0];
  const review = await deps.designReviews.read(project);
  const decisions = await stateDecisions(deps, project, review.decisions);
  return movedFrom(deps, project, last ? [head, last] : [head], {
    screen,
    state,
    decisions,
    comments: review.comments,
  });
}

const changed = () => fail(409, 'review_changed', 'The approval changed while it was being withdrawn. Try again.');

export async function clearDesignDecision(
  deps: DesignReviewDeps,
  project: string,
  { screen, state }: { screen: string; state?: string | undefined },
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  const sources = await movedSources(deps, project, screen, state);
  if (state === undefined) await deps.designReviews.clear(project, screen);
  else if ((await clearState(deps, project, screen, state)) === 'changed') return changed();
  for (const from of sources)
    if ((await clearState(deps, project, from.screen, from.state)) === 'changed') return changed();
  return { ok: true, value: undefined };
}
