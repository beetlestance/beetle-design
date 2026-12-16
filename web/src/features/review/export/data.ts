/* Comment export's two reads (decision 021): the comments that may be exported, and the report of
   a selection, both made by the installation so the browser and other clients cannot differ. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  checkCommentExportReport,
  checkCommentExportResponse,
  type CommentExportReport,
  type CommentExportResponse,
} from '@beetle-design/contracts';
import { csrfToken, getJson, write } from '../../../app/api.js';

export type ExportList = CommentExportResponse;
export type ExportItem = ExportList['current'][number];
export type ExportReport = CommentExportReport;

const exportPath = (project: string) => `/projects/${encodeURIComponent(project)}/comment-export`;

/** The list, read again each time the dialog opens: the review may have changed since. */
export function useExportList(project: string, revision: string) {
  return useQuery({
    queryKey: ['comment-export', project, revision],
    queryFn: () =>
      getJson(`${exportPath(project)}?revision=${encodeURIComponent(revision)}`, checkCommentExportResponse),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

/** The report of the chosen comments. It is a POST, so it carries the session's CSRF token; it
    changes nothing. While a new selection's report is on its way the last one stays on screen,
    marked as a placeholder so nothing copies it. */
export function useExportReport(project: string, revision: string, chosen: readonly string[]) {
  const comments = [...chosen].sort();
  return useQuery({
    queryKey: ['comment-export-report', project, revision, comments],
    queryFn: async () =>
      write(
        exportPath(project),
        {
          method: 'POST',
          csrf: await csrfToken(),
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ revision, comments }),
        },
        checkCommentExportReport,
      ),
    enabled: comments.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/** `<project>-<revision label>-comments.md`, the label kept to letters, digits, `.`, `_` and `-`. */
export function reportFileName(project: string, revision: { id: string; label: string }): string {
  const label = revision.label
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
    .slice(0, 80);
  return `${project}-${label || revision.id.slice(0, 8)}-comments.md`;
}

/** Saves the report as a file through a temporary object URL. */
export function downloadReport(markdown: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Puts the report on the clipboard; false when the browser does not allow it. */
export async function copyReport(markdown: string): Promise<boolean> {
  try {
    if (!navigator.clipboard) return false;
    await navigator.clipboard.writeText(markdown);
    return true;
  } catch {
    return false;
  }
}
