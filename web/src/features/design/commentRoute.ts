/* The way to a comment: its screen, and for one on a component that component over it. */
import type { DesignComment } from '@beetle-design/contracts';
import { carried, screenPath, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export function commentRoute(
  { project, design }: ReadyWorkspace,
  search: URLSearchParams,
  { comment, screen }: { comment: DesignComment; screen: string },
  change: Change,
): string {
  const name = comment.component;
  const own = name !== undefined && Object.hasOwn(design.components, name);
  // A component's comment outlives the screen its drawing came from.
  const to = own && !design.screens.some((s) => s.id === screen) ? design.file.entry : screen;
  return screenPath(project, to) + carried(search, { ...change, ...(own && { list: 'components', component: name }) });
}
