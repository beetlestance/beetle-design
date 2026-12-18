/* Synthetic comments for the comment-link screens. The installation's review stays as it is: the
   page's own reads of review.json get the sample's review with three comments on the light inbox,
   so no other screen (queue order, counts, Home) changes. The comments name the revision and the
   SHA-256 of the shot the installation serves, so they read as made on it. */
import type { Page, Route } from '@playwright/test';

/** The shot the comments are pinned on: the sample's light desktop inbox. */
export const COMMENTED_SHOT = 'inbox-light-desktop';

/** The comment ids, in the panel's order. */
export const COMMENT_IDS = ['c-sample-chips', 'agent:sample.fix-2', 'c-sample-count'] as const;

interface ManifestShot {
  id: string;
  sha256: string;
  width: number;
  height: number;
}

async function shotOf(page: Page, project: string, revision: string): Promise<ManifestShot> {
  const answer = await page.request.get(`/api/v1/projects/${project}/revisions/${revision}`);
  const body = (await answer.json()) as { manifest: { shots: ManifestShot[] } };
  const shot = body.manifest.shots.find((s) => s.id === COMMENTED_SHOT);
  if (!shot) throw new Error(`The sample has no shot ${COMMENTED_SHOT}`);
  return shot;
}

function commentsOn(revision: string, shot: ManifestShot) {
  const pin = (x: number, y: number) => ({ x: Math.round(shot.width * x), y: Math.round(shot.height * y) });
  const base = { at: '2026-12-16T04:43:00.000Z', revision, shot: shot.id, sha256: shot.sha256 };
  const fix = (note: string) => ({ revision, note, at: '2026-12-16T05:10:00.000Z', by: 'token:push' });
  return [
    {
      ...base,
      id: COMMENT_IDS[0],
      by: 'local',
      pin: pin(0.3, 0.2),
      text: 'The filter chips sit too close to the heading. Give them 8 px more space.',
      status: 'open',
    },
    {
      ...base,
      id: COMMENT_IDS[1],
      by: 'local',
      pin: pin(0.45, 0.42),
      text: 'The first task’s check mark is darker than the others.',
      status: 'fixed',
      resolution: fix('The check marks use one colour now.'),
    },
    {
      ...base,
      id: COMMENT_IDS[2],
      by: 'local',
      pin: pin(0.2, 0.08),
      text: 'The open count should say “open tasks”.',
      status: 'reopened',
      resolution: fix('Renamed the count.'),
    },
  ];
}

/** Answers the page's reads of the sample's review with the synthetic comments added, and lets
    Copy link use the clipboard (Chromium's permissions). */
export async function withComments(page: Page): Promise<void> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await answerWithComments(page);
}

/** Answers the page's reads of the sample's review with the synthetic comments added (any browser). */
export async function answerWithComments(page: Page): Promise<void> {
  await page.route(/\/api\/v1\/projects\/_sample\/revisions\/([0-9a-f]{32})\/review\.json$/, async (route: Route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const revision = /revisions\/([0-9a-f]{32})\//.exec(route.request().url())?.[1] ?? '';
    const response = await route.fetch();
    const review = (await response.json()) as {
      cases: Record<string, unknown>;
      people?: Record<string, unknown>;
    };
    const shot = await shotOf(page, '_sample', revision);
    review.cases.inbox = { comments: commentsOn(revision, shot) };
    review.people = {
      ...review.people,
      local: { name: 'Owner', kind: 'local' },
      'token:push': { name: 'Agent (push token)', kind: 'agent' },
    };
    await route.fulfill({ response, json: review });
  });
}
