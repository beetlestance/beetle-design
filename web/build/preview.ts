/* A handoff's preview.html without its data: one file that opens from disk and fetches nothing. The
   backend writes a version's title and data into it (`backend/src/domain/handoff-preview.ts`). */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { closedPolicy, inlineScript } from './inline.js';

const source = (name: string) => readFile(resolve(import.meta.dirname, '../preview', name), 'utf8');

const framePage = (code: string) =>
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Design</title>' +
  `<script>${code}</script></head><body></body></html>`;

/** The page's policy also holds for its frame, which `srcdoc` makes. */
export async function previewPage(): Promise<string> {
  const [page, css, frame, script] = await Promise.all([
    source('page.html'),
    source('page.css'),
    inlineScript('preview/frame.ts'),
    inlineScript('preview/page.ts'),
  ]);
  const parts = {
    policy: closedPolicy([script, frame]),
    style: css.trim(),
    frame: JSON.stringify(framePage(frame.code)).replaceAll('<', '\\u003c'),
    script: script.code,
  };
  return Object.entries(parts).reduce((html, [name, text]) => {
    const [before, after, more] = html.split(`<!--bd:${name}-->`);
    if (before === undefined || after === undefined || more !== undefined)
      throw new Error(`web/preview/page.html must have one place for its ${name}`);
    return before + text + after;
  }, page);
}
