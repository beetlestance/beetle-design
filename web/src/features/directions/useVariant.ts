/* A variant's files at its head, as a design's views read them; today's design needs none. */
import { useMemo } from 'react';
import type { People } from '../../app/people.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useDirectionFiles, type Direction } from './data.js';
import { columnWorkspace, directionAnswer } from './model.js';

export interface Variant {
  /** Undefined while its files are on their way. */
  workspace: ReadyWorkspace | undefined;
  failed: boolean;
  retry: () => void;
}

/** What was read of a variant's files; nothing while those held are another's. */
function readOf(data: ReturnType<typeof useDirectionFiles>['data'], id: string | undefined) {
  const parsed = data?.id === id ? data?.parsed : undefined;
  return { design: parsed?.ok ? parsed.design : undefined, invalid: parsed?.ok === false };
}

export function useVariant(today: ReadyWorkspace, direction?: Direction, people?: People): Variant {
  const { project } = today;
  const files = useDirectionFiles(project, direction?.id ?? '', direction?.head.id);
  const { design, invalid } = readOf(files.data, direction?.id);
  const answer = useMemo(
    () => direction && directionAnswer(today.answer, direction, people),
    [today.answer, direction, people],
  );
  const retry = () => void files.refetch();
  if (!direction) return { workspace: today, failed: false, retry };
  return {
    workspace: design && answer && columnWorkspace(project, answer, design, direction),
    failed: invalid || (files.isError && !files.data),
    retry,
  };
}
