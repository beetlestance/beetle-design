/* Which states of each variant on view look different from today's design, found as Review finds
   what changed (design/changed): the installation lists the screens made of something else, and
   this browser draws their states, once the reader is still, and keeps what it finds. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueries } from '@tanstack/react-query';
import { checkDesignDiffersResponse, type DesignDiffersResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { planOf, type Plan } from '../design/changed/plan.js';
import { changesSoFar, sameState, subscribe } from '../design/changed/run.js';
import { loaded, useDrawing } from '../design/changed/useChanged.js';
import { pathOf } from '../design/data.js';
import type { Design, ScreenDef } from '../design/model.js';
import { useKeptChanges } from '../design/results.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Compared, ComparedBy, ScreenLooks } from './compared.js';
import { directionFilesQuery, type Direction } from './data.js';
import { rememberSeen } from './sameVariants.js';

/** What the installation and the variant's files say has to be drawn; `design` undefined until
    both have answered. */
interface Read {
  direction: Direction;
  design: Design | undefined;
  plan: Plan | undefined;
  failed: boolean;
}

function useRead({ project, design, version }: ReadyWorkspace, directions: readonly Direction[]): Read[] {
  const differs = useQueries({
    queries: directions.map(({ id, head }) => ({
      queryKey: ['design-differs', project, head.id, version.id, id],
      queryFn: () => {
        const query = new URLSearchParams({ against: version.id, direction: id }).toString();
        return getJson(`${pathOf(project)}/versions/${head.id}/differs?${query}`, checkDesignDiffersResponse);
      },
      staleTime: Infinity,
    })),
  });
  const files = useQueries({
    queries: directions.map(({ id, head }) => directionFilesQuery(project, id, head.id)),
  });
  const key = [
    design.versionId,
    ...directions.map((d, i) =>
      [d.head.id, differs[i]?.dataUpdatedAt, files[i]?.dataUpdatedAt, differs[i]?.isError, files[i]?.isError].join(':'),
    ),
  ].join();
  return useMemo(
    () =>
      directions.map((direction, i) =>
        readOf(design, direction, {
          screens: differs[i]?.data?.screens,
          files: files[i]?.data,
          error: differs[i]?.isError === true || files[i]?.isError === true,
        }),
      ),
    [key],
  );
}

interface Answers {
  screens: DesignDiffersResponse['screens'] | undefined;
  files: Awaited<ReturnType<ReturnType<typeof directionFilesQuery>['queryFn']>> | undefined;
  error: boolean;
}

function readOf(today: Design, direction: Direction, { screens, files, error }: Answers): Read {
  const parsed = files?.parsed;
  const variant = parsed?.ok ? parsed.design : undefined;
  // Only what the variant is listed to change is drawn.
  const listed = screens?.filter((s) => direction.differs.includes(s.screen));
  const plan = variant && listed && planOf(variant, today, listed);
  return { direction, design: variant, plan, failed: error || parsed?.ok === false };
}

const looksOf = (screens: Map<string, ScreenLooks>, screen: string) => {
  const found = screens.get(screen) ?? { changed: false, differs: new Set(), unread: new Set(), comparing: new Set() };
  screens.set(screen, found);
  return found;
};

/** What only one side has differs without drawing: a new state, or one the variant no longer has. */
function outright(screens: Map<string, ScreenLooks>, today: Design, { direction, design, plan }: Read) {
  for (const place of plan?.outright ?? []) {
    const [screen = '', state = ''] = place.split('/');
    looksOf(screens, screen).differs.add(state);
  }
  for (const was of today.screens.filter((s) => direction.differs.includes(s.id)))
    removed(
      screens,
      was,
      design?.screens.find((s) => s.id === was.id),
    );
}

function removed(screens: Map<string, ScreenLooks>, was: ScreenDef, is: ScreenDef | undefined) {
  if (!is) looksOf(screens, was.id).changed = true;
  for (const { id } of was.states) if (!is?.states.some((s) => s.id === id)) looksOf(screens, was.id).differs.add(id);
}

function comparedOf(project: string, today: Design, read: Read): Compared | undefined {
  const { plan, failed, design } = read;
  if (failed) return { settling: false, failed, design, screens: new Map() };
  if (!plan) return undefined;
  const screens = new Map<string, ScreenLooks>();
  let settling = false;
  for (const [screen, { changed, states }] of plan.screens) {
    if (changed) looksOf(screens, screen).changed = true;
    for (const [state, units] of states) {
      const same = sameState(project, units);
      if (same === false) looksOf(screens, screen).differs.add(state);
      if (same === null) looksOf(screens, screen).unread.add(state);
      if (same === undefined) looksOf(screens, screen).comparing.add(state);
      settling ||= same === undefined;
    }
  }
  outright(screens, today, read);
  return { settling, failed, design, screens };
}

/** What is now known of the screens a variant changes: the same, or the states seen to differ. */
function seenOf(direction: Direction, compared: Compared | undefined) {
  if (!compared || compared.failed) return [];
  return direction.differs.flatMap((screen) => {
    const found = compared.screens.get(screen);
    const differs = [...(found?.differs ?? [])];
    // Still being compared with nothing found yet: nothing is known.
    if (found && !found.changed && differs.length === 0) return [];
    return [{ direction, screen, same: !found, differs }];
  });
}

/** By direction id; `directions` in the order their states are wanted. One not yet read is absent. */
export function useVariantsChanged(
  workspace: ReadyWorkspace,
  directions: readonly Direction[],
  /** The state on view, drawn before the others. */
  state: string | undefined,
): ComparedBy {
  const { project, design, version, coverage } = workspace;
  const read = useRead(workspace, directions);
  const plans = useMemo(() => read.map((r): [string, Plan | undefined] => [r.direction.id, r.plan]), [read]);
  useDrawing('variants', { project, plans, ready: loaded(coverage), state });
  const drawn = useSyncExternalStore(subscribe, changesSoFar);
  const kept = useKeptChanges();
  const found = useMemo(
    () => new Map(read.map((r) => [r.direction.id, comparedOf(project, design, r)])),
    [project, design, read, drawn, kept],
  );
  useEffect(() => {
    rememberSeen(
      { project, today: version.id },
      read.flatMap((r) => seenOf(r.direction, found.get(r.direction.id))),
    );
  }, [project, version.id, read, found]);
  return found;
}
