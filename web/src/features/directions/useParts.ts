/* The components and Stylesheet pages of today's design and of the variants on view, and what each
   variant changes of them, worked out here from the files already read for the screens. */
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { Design } from '../design/model.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Looks } from './compared.js';
import { directionFilesQuery, type Direction } from './data.js';
import { listParts, partChanged, type PartLists, type VariantPart } from './parts.js';
import { useBases } from './useVariantsChanged.js';

/** A variant's design and that of the version it began from; undefined until read. */
export interface VariantDesigns {
  design: Design | undefined;
  base: Design | undefined;
  failed: boolean;
}

function looksOfPart(found: VariantDesigns | undefined, part: VariantPart, skin: string): Looks {
  if (found?.failed) return 'unread';
  if (!found?.design || !found.base) return 'comparing';
  return partChanged(found.design, found.base, part, skin) ? 'differs' : 'same';
}

type Files = { data?: Awaited<ReturnType<ReturnType<typeof directionFilesQuery>['queryFn']>>; isError: boolean };

function designsOfOne(
  files: Files | undefined,
  base: { design: Design | undefined; error: boolean } | undefined,
): VariantDesigns {
  const parsed = files?.data?.parsed;
  const failed = [parsed?.ok === false, files?.isError && !files.data, base?.error].includes(true);
  return { design: parsed?.ok ? parsed.design : undefined, base: base?.design, failed };
}

/** `directions`: those to read, the open ones and a closed one in view. */
export function useParts(workspace: ReadyWorkspace, directions: readonly Direction[], skin: string) {
  const { project, design: today } = workspace;
  const bases = useBases(workspace, directions);
  const files: Files[] = useQueries({
    queries: directions.map(({ id, head }) => directionFilesQuery(project, id, head.id)),
  });
  const designs = new Map(
    directions.map((direction, i) => [direction.id, designsOfOne(files[i], bases.get(direction.from.id))]),
  );
  const read = [today, ...[...designs.values()].flatMap((d) => d.design ?? [])];
  const key = `${skin} ${read.map((d) => `${d.versionId}:${d.direction ?? ''}`).join()}`;
  const lists: PartLists = useMemo(() => listParts(read, skin), [key]);
  return {
    designs,
    lists,
    skin,
    looks: (direction: Direction, part: VariantPart) => looksOfPart(designs.get(direction.id), part, skin),
  };
}

export type Parts = ReturnType<typeof useParts>;

/** The first part, components before pages, that one of `directions` is known to change. */
export function firstPart(parts: Parts, directions: readonly Direction[]): VariantPart | undefined {
  const { components, pages } = parts.lists;
  return [...components, ...pages].find((part) => directions.some((d) => parts.looks(d, part) === 'differs'));
}
