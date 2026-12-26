/* The way to a comment: its screen, and over it its component or its Stylesheet page. */
import type { DesignComment } from '@beetle-design/contracts';
import { namedPages, pageOfComment } from './stylesheet/comments.js';
import { carried, screenPath, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export function commentRoute(
  { project, design }: ReadyWorkspace,
  search: URLSearchParams,
  { comment, screen }: { comment: DesignComment; screen: string },
  change: Change,
): string {
  const name = comment.component;
  const page = pageOfComment(design, comment);
  const paged = page !== undefined && namedPages(design).some((p) => p.id === page);
  const own = !paged && name !== undefined && Object.hasOwn(design.components, name);
  // Such a comment outlives the screen it was made from.
  const off = paged || own;
  const to = off && !design.screens.some((s) => s.id === screen) ? design.file.entry : screen;
  const at = {
    ...(own && { list: 'components', component: name }),
    ...(paged && { list: 'stylesheet', style: page }),
  };
  return screenPath(project, to) + carried(search, { ...change, ...at });
}
