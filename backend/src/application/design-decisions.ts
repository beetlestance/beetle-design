/* Approving a design's screen, or one of its states, and withdrawing that. Without a state both mean
   the whole screen, every state. */
import type { DesignDecision, DesignDecisionRequest } from '@beetle-design/contracts';
import { statesOf } from '../domain/design-review.js';
import type { Actor } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { missing, refused, unknownVersion, versionFiles, type DesignReviewDeps } from './design-review.js';
import { screenStatesOf } from './state-decisions.js';

/** Why the version's screen takes no decision: it lacks the screen, or the state. */
function lacking(files: ReadonlyMap<string, string>, screen: string, state: string | undefined) {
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
  const problem = lacking(files, screen, request.state);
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

export async function clearDesignDecision(
  deps: DesignReviewDeps,
  project: string,
  { screen, state }: { screen: string; state?: string | undefined },
): Promise<Outcome<undefined>> {
  if (!(await deps.designs.design(project))) return missing();
  if (state === undefined) await deps.designReviews.clear(project, screen);
  else if ((await clearState(deps, project, screen, state)) === 'changed')
    return fail(409, 'review_changed', 'The approval changed while it was being withdrawn. Try again.');
  return { ok: true, value: undefined };
}
