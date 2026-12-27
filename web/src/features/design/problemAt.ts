/* Where a design's problem is looked at from, and the way to Review there. */
import type { Results } from './checkStore.js';
import { carried, screenPath } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export interface At {
  workspace: ReadyWorkspace;
  params: URLSearchParams;
  results: Results;
}

export const reviewAt = ({ workspace, params }: At, screen: string, change: Record<string, string | undefined>) =>
  screenPath(workspace.project, screen) + carried(params, change);
