/* A comment on the Stylesheet: a page of it and, when an item was pressed, that token of tokens.json
   or motion of styles/motion.css by name (docs/system/designs.md). Pure. */
import { stylePageOf, type DesignComment } from '@beetle-design/contracts';
import type { DesignProblem } from './design.js';
import { motionsIn, MOTIONS_FILE } from './motions.js';

export type StyleSpot = NonNullable<DesignComment['style']>;

const TOKENS_FILE = 'tokens.json';

function tokenNames(text: string | undefined): string[] {
  const { all = {}, skins = {} } = JSON.parse(text ?? '{}') as {
    all?: Record<string, string>;
    skins?: Record<string, Record<string, string>>;
  };
  return [...new Set([all, ...Object.values(skins)].flatMap((set) => Object.keys(set)))];
}

/** Whether these files still hold what the comment is on: its token or motion, or, for one on the
    page alone, anything of that page. */
export function styleHeld(files: ReadonlyMap<string, string>): (style: StyleSpot) => boolean {
  let read: { name: string; page: string | undefined }[] | undefined;
  return ({ page, name }) => {
    read ??= [
      ...tokenNames(files.get(TOKENS_FILE)).map((n) => ({ name: n, page: stylePageOf(n) })),
      ...motionsIn(files.get(MOTIONS_FILE) ?? '').map((n) => ({ name: n, page: 'motion' })),
    ];
    return read.some((item) => item.page === page && (name === undefined || item.name === name));
  };
}

export function styleProblem(
  files: ReadonlyMap<string, string>,
  style: StyleSpot,
  file: string,
): DesignProblem | undefined {
  const problem = (message: string) => ({ path: file, message });
  if (file !== TOKENS_FILE && file !== MOTIONS_FILE)
    return problem(`is not ${TOKENS_FILE} or ${MOTIONS_FILE}, which a comment on the stylesheet names`);
  if (styleHeld(files)(style)) return undefined;
  return problem(
    style.name === undefined
      ? `the version has nothing on the ${style.page} page`
      : `the version has no ${style.name} on the ${style.page} page`,
  );
}
