/* The page a handoff's preview.html is made from, read once at startup. The web build writes it and the
   backend's build puts it beside the program (tools/build-backend.ts). */
import { readFile } from 'node:fs/promises';
import { previewPageProblem } from '../domain/handoff-preview.js';

export async function readPreviewPage(file: string): Promise<string> {
  const page = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    throw new Error(
      `The page for previews could not be read (${error.code}): ${file}. \`npm run build:web\` makes it.`,
    );
  });
  const problem = previewPageProblem(page);
  if (problem !== undefined) throw new Error(`The page for previews cannot be used, ${problem}: ${file}`);
  return page;
}
