/* Which states each variant on view changes: those that look different from the version it began
   from, so that what today's design changed since is not taken as the variant's. Found as Review
   finds what changed (design/changed): the installation lists the screens made of something else,
   and this browser draws their states, once the reader is still, and keeps what it finds. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueries } from '@tanstack/react-query';
import { checkDesignDiffersResponse, type DesignDiffersResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import { planOf, type Plan } from '../design/changed/plan.js';
import { changesSoFar, sameAmong, subscribe, takenIn } from '../design/changed/run.js';
import { loaded, useDrawing } from '../design/changed/useChanged.js';
import { filesQuery, pathOf } from '../design/data.js';
import type { Design, ScreenDef } from '../design/model.js';
import { useKeptChanges } from '../design/results.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Compared, ComparedBy, ScreenLooks } from './compared.js';
import { directionFilesQuery, type Direction } from './data.js';
import { rememberSeen } from './sameVariants.js';

/** What the installation and the files say has to be drawn; `design`, the variant's, and `base`,
    that of the version it began from, undefined until read. */
interface Read {
  direction: Direction;
  design: Design | undefined;
  base: Design | undefined;
  plan: Plan | undefined;
  failed: boolean;
}

/** The design of each version a variant began from, by id. Today's is already read; one shared by
    several variants is read once. */
function useBases({ project, design }: ReadyWorkspace, directions: readonly Direction[]) {
  const earlier = [...new Set(directions.map((d) => d.from.id))].filter((id) => id !== design.versionId);
  const files = useQueries({ queries: earlier.map((id) => filesQuery(project, id)) });
  return new Map<string, Base>([
    [design.versionId, { design, at: 0, error: false }],
    ...earlier.map((id, i): [string, Base] => {
      const parsed = files[i]?.data?.parsed;
      const error = files[i]?.isError === true || parsed?.ok === false;
      return [id, { design: parsed?.ok ? parsed.design : undefined, at: files[i]?.dataUpdatedAt ?? 0, error }];
    }),
  ]);
}

interface Base {
  design: Design | undefined;
  /** When it was read. */
  at: number;
  error: boolean;
}

function useRead(workspace: ReadyWorkspace, directions: readonly Direction[]): Read[] {
  const { project, design } = workspace;
  const bases = useBases(workspace, directions);
  const differs = useQueries({
    queries: directions.map(({ id, head, from }) => ({
      queryKey: ['design-differs', project, head.id, from.id, id],
      queryFn: () => {
        const query = new URLSearchParams({ against: from.id, direction: id }).toString();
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
    ...directions.map((d, i) => {
      const base = bases.get(d.from.id);
      const read = [differs[i]?.dataUpdatedAt, files[i]?.dataUpdatedAt, base?.at];
      return [d.head.id, ...read, differs[i]?.isError, files[i]?.isError, base?.error].join(':');
    }),
  ].join();
  return useMemo(
    () =>
      directions.map((direction, i) =>
        readOf(bases.get(direction.from.id)?.design, direction, {
          screens: differs[i]?.data?.screens,
          files: files[i]?.data,
          error: [differs[i]?.isError, files[i]?.isError, bases.get(direction.from.id)?.error].includes(true),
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

function readOf(base: Design | undefined, direction: Direction, { screens, files, error }: Answers): Read {
  const parsed = files?.parsed;
  const variant = parsed?.ok ? parsed.design : undefined;
  // Only what the variant is listed to change is drawn.
  const listed = screens?.filter((s) => direction.differs.includes(s.screen));
  const plan = variant && base && listed && planOf(variant, base, listed);
  return { direction, design: variant, base, plan, failed: error || parsed?.ok === false };
}

const looksOf = (screens: Map<string, ScreenLooks>, screen: string) => {
  const found = screens.get(screen) ?? { changed: false, differs: new Set(), unread: new Set(), comparing: new Set() };
  screens.set(screen, found);
  return found;
};

/** What only one side has differs without drawing: a new state, or one the variant no longer has
    anywhere. */
function outright(screens: Map<string, ScreenLooks>, { direction, design, base, plan }: Read, taken: Taken) {
  for (const place of plan?.outright ?? []) {
    const [screen = '', state = ''] = place.split('/');
    looksOf(screens, screen).differs.add(state);
  }
  for (const was of base?.screens.filter((s) => direction.differs.includes(s.id)) ?? [])
    removed(screens, was, { is: design?.screens.find((s) => s.id === was.id), taken });
}

type Taken = ReadonlySet<string>;

function removed(
  screens: Map<string, ScreenLooks>,
  was: ScreenDef,
  { is, taken }: { is: ScreenDef | undefined; taken: Taken },
) {
  if (!is) looksOf(screens, was.id).changed = true;
  for (const { id } of was.states)
    if (!is?.states.some((s) => s.id === id) && !taken.has(`${was.id}/${id}`)) looksOf(screens, was.id).differs.add(id);
}

/** Which of a screen's sets a state that is not the same goes into, by what `sameAmong` found. */
const WHERE = { false: 'differs', null: 'unread', undefined: 'comparing' } as const;

function comparedOf(project: string, read: Read): Compared | undefined {
  const { plan, failed, design } = read;
  if (failed) return { settling: false, failed, design, screens: new Map() };
  if (!plan) return undefined;
  const screens = new Map<string, ScreenLooks>();
  const taken = takenIn(project, plan);
  let settling = false;
  for (const [screen, { reshaped, lost, states }] of plan.screens) {
    if (reshaped || lost.some((place) => !taken.has(place))) looksOf(screens, screen).changed = true;
    for (const [state, against] of states) {
      const same = sameAmong(project, against);
      settling ||= same === undefined;
      if (same !== true) looksOf(screens, screen)[WHERE[String(same) as keyof typeof WHERE]].add(state);
    }
  }
  outright(screens, read, taken);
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
  const { project, version, coverage } = workspace;
  const read = useRead(workspace, directions);
  const plans = useMemo(() => read.map((r): [string, Plan | undefined] => [r.direction.id, r.plan]), [read]);
  useDrawing('variants', { project, plans, ready: loaded(coverage), state });
  const drawn = useSyncExternalStore(subscribe, changesSoFar);
  const kept = useKeptChanges();
  const found = useMemo(
    () => new Map(read.map((r) => [r.direction.id, comparedOf(project, r)])),
    [project, read, drawn, kept],
  );
  useEffect(() => {
    rememberSeen(
      { project, today: version.id },
      read.flatMap((r) => seenOf(r.direction, found.get(r.direction.id))),
    );
  }, [project, version.id, read, found]);
  return found;
}
