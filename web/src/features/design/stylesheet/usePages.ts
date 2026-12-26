/* The Stylesheet's pages of the version shown, and of the version before it, which Changed is held
   against. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useComponentChanges } from '../changed/context.js';
import { filesQuery } from '../data.js';
import { earlierThan } from '../CompareButton.js';
import type { ReadyWorkspace } from '../workspace.js';
import { pagesOf, type Page } from './pages.js';

export function usePages({ project, answer, version, design, direction }: ReadyWorkspace, skin: string) {
  const since = useComponentChanges();
  const previous = since && !direction ? earlierThan(answer.versions, version)?.id : undefined;
  const { data } = useQuery({ ...filesQuery(project, previous), enabled: previous !== undefined });
  const pages = useMemo(() => pagesOf(design, skin), [design, skin]);
  const before = useMemo((): Page[] | undefined => {
    if (!data) return undefined;
    return data.parsed.ok ? pagesOf(data.parsed.design, skin) : [];
  }, [data, skin]);
  const held = since && previous !== undefined ? { label: since.label, settling: before === undefined } : undefined;
  return { pages, before: held ? before : undefined, since: held };
}
