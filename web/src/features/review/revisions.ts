/* How revisions are named: v1, v2, … in the order they were uploaded. The bundle's label, a commit
   or other words, is said beside the name. */
import { useCallback } from 'react';
import { useRevisionList, type RevisionItem } from './compare/data.js';
import { shortId } from './useRevisionLabel.js';

/** The name of the revision at `at` in a list that is newest first and holds `total` in all. */
const nameAt = (total: number, at: number) => `v${total - at}`;

/** A revision's short name by id; `label` (else the short id) until the list that names it is read. */
export function useRevisionName(project: string) {
  const { revisions, total } = useRevisionList(project);
  return useCallback(
    (id: string, label?: string) => {
      const at = revisions.findIndex((r) => r.id === id);
      return at < 0 || total === undefined ? (label ?? shortId(id)) : nameAt(total, at);
    },
    [revisions, total],
  );
}

/** "commit 7be0d13" for a label that is a commit, else the label as written. */
export const sourceOf = (label: string) => (/^[0-9a-f]{7,40}$/i.test(label) ? `commit ${label}` : label);

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });
const dated = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** When a version's pictures were cleared, in words. */
export const clearedOn = (at: string) => `were cleared on ${dated.format(new Date(at))}`;

export interface RevisionRow {
  revision: RevisionItem;
  name: string;
  /** "commit 7be0d13 · built from design v1 · 12 March". */
  meta: string;
}

export function revisionRows(revisions: readonly RevisionItem[], total: number): RevisionRow[] {
  return revisions.map((revision, at) => ({
    revision,
    name: nameAt(total, at),
    meta: [
      sourceOf(revision.label),
      revision.design && `built from design ${revision.design.name}`,
      day.format(new Date(revision.createdAt)),
      revision.cleared && 'pictures cleared',
    ]
      .filter(Boolean)
      .join(' · '),
  }));
}
