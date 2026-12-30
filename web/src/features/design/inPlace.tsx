/* What Review puts on the stage in place of a screen: a component or a Stylesheet page the link
   names, and in a design without screens the first there is. */
import { Navigate } from 'react-router-dom';
import { ComponentReview } from './ComponentReview.js';
import { componentPages } from './componentSheets.js';
import { toComponent } from './componentSection.js';
import { screenUnder, type ScreenDef } from './model.js';
import { NoScreens } from './NoScreen.js';
import { pageOfComponent, pagesOf } from './stylesheet/pages.js';
import { toPage } from './stylesheet/section.js';
import { StylesheetReview } from './stylesheet/StylesheetReview.js';
import { carried, screenPath, useQueryChange, withQuery, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

const hasPages = ({ design }: ReadyWorkspace) => pagesOf(design, design.file.skins[0]?.id ?? '').length > 0;

/** The component the link puts on the stage, and the screen that stays under it. */
function componentOver({ design }: ReadyWorkspace, screen: ScreenDef | undefined, name: string | null) {
  const under = screen ?? screenUnder(design);
  return name !== null && Object.hasOwn(design.components, name) ? { name, screen: under } : undefined;
}

/** A Stylesheet page on the stage, or a component alone, in place of the screen under it. */
export function inPlaceOf(workspace: ReadyWorkspace, screen: ScreenDef | undefined, params: URLSearchParams) {
  const { design, project } = workspace;
  const under = screen ?? screenUnder(design);
  const style = params.get('style');
  if (style !== null && hasPages(workspace))
    return <StylesheetReview workspace={workspace} screen={under} page={style} />;
  const over = componentOver(workspace, screen, params.get('component'));
  if (!over) return undefined;
  // Icons and artworks, and the comments on them, are on their page.
  const piece = pageOfComponent(design, over.name);
  if (piece) {
    const { comment, panel, inspect } = Object.fromEntries(params);
    const at = { ...toPage(piece), comment, panel, inspect };
    return <Navigate replace to={screenPath(project, under.id) + carried(params, at)} />;
  }
  return <ComponentReview workspace={workspace} {...over} />;
}

/** The first component's page, else the Stylesheet's first. */
function firstPart(workspace: ReadyWorkspace): Change | undefined {
  const component = componentPages(workspace.design)[0]?.names[0];
  if (component !== undefined) return toComponent(component);
  const page = pagesOf(workspace.design, workspace.design.file.skins[0]?.id ?? '')[0];
  return page && toPage(page.id);
}

/** Review's address without a screen, and any screen's in a design that has none: the link keeps all
    it says, so that the version menu goes either way. */
export function Unscreened({ workspace, id }: { workspace: ReadyWorkspace; id: string }) {
  const [params] = useQueryChange();
  const { design, project } = workspace;
  const to = (screen: string, change: Change) => {
    const query = withQuery(params, change).toString();
    return <Navigate replace to={`${screenPath(project, screen)}${query && `?${query}`}`} />;
  };
  if (design.screens.length > 0) return to(screenUnder(design).id, {});
  if (id !== '') return to('', {});
  // A component or page the version does not have gives way to one it has.
  const first = firstPart(workspace);
  return first ? to('', { style: undefined, component: undefined, ...first }) : <NoScreens workspace={workspace} />;
}
